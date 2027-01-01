import { createHash } from "node:crypto";
import sanitizeHtml from "sanitize-html";
import { decodeStoredRichText, newsGalleryInputSchema, newsVideoPublishedSchema, type NewsGalleryEntry, type EditorialMediaAsset, type EditorialMediaMetadata, type EditorialMediaPage, type EditorialMediaSearch } from "@repo/shared-schema";
import { prisma } from "../../../config/prisma";
import { runInTransaction } from "../../../config/transaction";
import { sanitizeRichText } from "../../../lib/rich-text";
import type { MediaAsset, Prisma, NewsMediaPlacement } from "../../../generated/prisma/client";
import { storageAdapter, type UploadResult } from "./storage-adapter";

export class MediaRegistryError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}

const PROVIDER = "cloudinary";
type Client = Prisma.TransactionClient;
type RevisionInput = {
  newsId: bigint; version: number; thumbnailUrl: string | null;
  thumbnailPublicId: string | null; gallery: Prisma.JsonValue; content: string | null;
};
type Placement = { placement: NewsMediaPlacement; ordinal: number; sourceUrl: string; sourcePublicId: string | null; expectedAssetId?: string };
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
function host(url: string) {
  try { const u = new URL(url); return ["https:", "http:"].includes(u.protocol) ? u.host : null; }
  catch { return null; }
}

/** Use the same allowlist as the article renderer, then the existing HTML
 * parser's decoded attributes. Never regex-scrape markup or reconstruct a
 * provider identity from a URL. Coverage, gallery and inline positions are
 * distinct; duplicate image occurrences remain distinct. */
export function extractMediaPlacements(revision: RevisionInput): Placement[] {
  const uses: Placement[] = [];
  if (revision.thumbnailUrl) uses.push({placement:"COVER",ordinal:0,sourceUrl:revision.thumbnailUrl,sourcePublicId:revision.thumbnailPublicId});
  if (Array.isArray(revision.gallery)) {
    revision.gallery.forEach((photo,i) => {
      if (photo && typeof photo === "object" && !Array.isArray(photo) && typeof photo.url === "string" && photo.url) {
        uses.push({placement:"GALLERY",ordinal:i,sourceUrl:photo.url,sourcePublicId:null,
          ...(typeof photo.assetId === "string" ? {expectedAssetId:photo.assetId} : {})});
      }
    });
  }
  if (revision.content) {
    let ordinal = 0;
    sanitizeHtml(sanitizeRichText(decodeStoredRichText(revision.content)), {
      allowedTags:["img"],allowedAttributes:{img:["src"]},allowedSchemes:["https"],allowProtocolRelative:false,
      transformTags:{img:(_name,attrs)=>{
        if (attrs.src) uses.push({placement:"INLINE",ordinal:ordinal++,sourceUrl:attrs.src,sourcePublicId:null});
        return {tagName:"img",attribs:attrs};
      }},
    });
  }
  return uses;
}

/** A single short DB-only write lock. SERIALIZABLE transactions that saw an
 * older snapshot must retry on an intervening epoch write. No network under
 * this lock; runInTransaction retries only side-effect-free DB changes. */
async function lockRegistry(tx: Client) {
  const count = await tx.$executeRaw`UPDATE public.media_registry_state SET epoch = epoch + 1 WHERE id = 1`;
  if (count !== 1) throw new MediaRegistryError(503,"Media registry is unavailable");
}

/** Resolve a complete new/reordered gallery under the registry epoch lock.
 * The caller persists this canonical sequence and its references in the same
 * transaction. URL-only existing clients are supported only for exact matches;
 * no unknown external image is assigned a fabricated media identity. */
export async function normalizeGalleryForWrite(tx: Client, raw: unknown): Promise<NewsGalleryEntry[]> {
  const parsed = newsGalleryInputSchema.safeParse(raw);
  if (!parsed.success) throw new MediaRegistryError(400, "Gallery positions, image descriptions and credits must be valid");
  if (parsed.data.length === 0) return [];
  await lockRegistry(tx);
  const assets = await tx.mediaAsset.findMany({where:{url:{in:[...new Set(parsed.data.map(photo => photo.url))]}}});
  const byUrl = new Map(assets.map(asset => [asset.url,asset]));
  return parsed.data.map((photo, position) => {
    const asset=byUrl.get(photo.url);
    if (!asset) throw new MediaRegistryError(400, `Gallery image ${position + 1} is not a registered editorial asset`);
    if (photo.assetId && photo.assetId !== asset.id) throw new MediaRegistryError(409, `Gallery image ${position + 1} asset ID and URL do not match`);
    if (asset.status !== "ACTIVE" || !asset.verified || asset.resourceType !== "image") unavailable(asset);
    return {...photo, assetId:asset.id, position, url:asset.url};
  });
}

/** Check the persisted exact revision and ordinal again at both review
 * transitions. The registry epoch serializes this read with deletion and
 * reference changes. Existing unresolved snapshots can still be read, but
 * cannot be newly submitted/released as a photo story until repaired. */
export async function assertGalleryRevisionReady(tx: Client, newsId: bigint, version: number, raw: unknown) {
  const parsed = newsGalleryInputSchema.safeParse(raw);
  if (!parsed.success) throw new MediaRegistryError(400, "Gallery positions, image descriptions and credits must be valid");
  if (!parsed.data.length) return;
  await lockRegistry(tx);
  const refs = await tx.newsMediaReference.findMany({
    where:{newsId,version,placement:"GALLERY"},orderBy:{ordinal:"asc"},include:{asset:true},
  });
  if (refs.length !== parsed.data.length) throw new MediaRegistryError(409, "Gallery references are incomplete; repair and save a new draft before review");
  parsed.data.forEach((photo, position) => {
    const ref=refs[position];
    const asset=ref.asset;
    if (ref.ordinal!==position || ref.sourceUrl!==photo.url || !asset ||
      asset.url!==photo.url || (photo.assetId && asset.id!==photo.assetId)) {
      throw new MediaRegistryError(409, `Gallery image ${position + 1} is missing or mismatched; repair and save a new draft before review`);
    }
    if (asset.status!=="ACTIVE" || !asset.verified || asset.resourceType!=="image") unavailable(asset);
  });
}

/** Video posters reuse the exact registered COVER reference. This avoids
 * duplicate provider assets, untracked images and an incompatible placement
 * enum during rollback. Drafts may be incomplete, but review fails closed. */
export async function assertVideoRevisionReady(tx: Client, newsId: bigint, version: number,
  raw: unknown, thumbnailUrl: string | null, thumbnailAltText: string | null) {
  if (raw === null || raw === undefined) return;
  const parsed = newsVideoPublishedSchema.safeParse(raw);
  if (!parsed.success) throw new MediaRegistryError(400, "Video requires an approved identifier, poster, verified caption language and transcript");
  const { poster } = parsed.data;
  if (poster.url !== thumbnailUrl || poster.altText !== thumbnailAltText) {
    throw new MediaRegistryError(400, "Video poster must match the revision cover image and alt text");
  }
  await lockRegistry(tx);
  const ref = await tx.newsMediaReference.findFirst({
    where: { newsId, version, placement: "COVER", ordinal: 0 }, include: { asset: true },
  });
  if (!ref?.asset || ref.sourceUrl !== poster.url || ref.asset.url !== poster.url ||
      ref.asset.resourceType !== "image" || !ref.asset.verified || ref.asset.status !== "ACTIVE") {
    throw new MediaRegistryError(409, "Video poster must be an active, verified editorial cover asset");
  }
}

function unavailable(asset: MediaAsset): never {
  throw new MediaRegistryError(409, `Media asset is unavailable (${asset.status.toLowerCase()})`);
}

function sameProviderHint(url:string, publicId:string) {
  // A conservative guard against stale transformed/encoded aliases of a
  // tombstone. This does NOT establish identity or resolve a legacy use.
  try { const path = decodeURIComponent(new URL(url).pathname); return path.includes("/"+publicId); }
  catch { return false; }
}

async function indexPlacements(tx: Client, revision: RevisionInput, legacy=false) {
  const placements = extractMediaPlacements(revision);
  const sources = [...new Set(placements.map(p=>p.sourceUrl))].filter(url=>Buffer.byteLength(url,"utf8")<=2048);
  const assets = sources.length ? await tx.mediaAsset.findMany({where:{url:{in:sources}}}) : [];
  const exact = new Map(assets.map(a=>[a.url,a]));
  const unresolved = placements.filter(p=>!exact.has(p.sourceUrl));
  // Unknown aliases remain unresolved; do not let a deleted known identity
  // re-enter as a disguised placement through its provider ID.
  if (!legacy && unresolved.length) {
    const hints = [...new Set(unresolved.flatMap(p=>p.sourcePublicId?[p.sourcePublicId]:[]))];
    const origins = [...new Set(unresolved.flatMap(p=>{
      try { const u=new URL(p.sourceUrl);return u.protocol==="https:"?[u.origin+"/"]:[]; } catch{return [];}
    }))];
    const tombstones = hints.length || origins.length ? await tx.mediaAsset.findMany({
      where:{status:{not:"ACTIVE"},OR:[...(hints.length?[{publicId:{in:hints}}]:[]),...origins.map(origin=>({url:{startsWith:origin}}))]},
    }) : [];
    for (const a of tombstones) {
      if (unresolved.some(p=>p.sourcePublicId===a.publicId || (host(p.sourceUrl)===host(a.url) && sameProviderHint(p.sourceUrl,a.publicId)))) unavailable(a);
    }
  }
  for (const p of placements) {
    const a=exact.get(p.sourceUrl);
    if (!legacy && a && a.status!=="ACTIVE") unavailable(a);
    if (!legacy && a && p.sourcePublicId && p.sourcePublicId!==a.publicId) {
      throw new MediaRegistryError(409,"Cover URL and provider ID do not identify the same verified asset");
    }
    if (!legacy && p.expectedAssetId !== undefined && p.expectedAssetId !== a?.id) {
      throw new MediaRegistryError(409,"Gallery URL and asset ID do not identify the same verified asset");
    }
    const assetId=a?.status==="ACTIVE"&&a.verified&&(!p.sourcePublicId||p.sourcePublicId===a.publicId)&&
      (p.expectedAssetId===undefined||p.expectedAssetId===a.id)?a.id:null;
    const {expectedAssetId:_expectedAssetId,...storedPlacement}=p;
    await tx.newsMediaReference.upsert({
      where:{newsId_version_placement_ordinal:{newsId:revision.newsId,version:revision.version,placement:p.placement,ordinal:p.ordinal}},
      create:{...storedPlacement,newsId:revision.newsId,version:revision.version,sourceUrlHash:hash(p.sourceUrl),sourceHost:host(p.sourceUrl),assetId},
      // The placement's URL, ordinal and attribution are immutable. Re-index
      // only its resolved asset association, never its editorial content.
      update:{assetId},
    });
  }
  await tx.newsRevision.update({where:{newsId_version:{newsId:revision.newsId,version:revision.version}},data:{mediaReferencesIndexed:true}});
}

/** New revision creation, draft correction and withdrawal must call in the
 * same transaction. Existing historical revisions keep their original uses. */
export async function indexRevisionMedia(tx: Client, revision: RevisionInput) {
  await lockRegistry(tx);
  await indexPlacements(tx,revision);
}

/** Read-only dry run by default. Explicit apply only sets associations/index
 * markers, NEVER changes the news revision, guesses identity, or calls storage. */
export async function inventoryRevisionMedia(revision: RevisionInput, apply=false) {
  if (apply) await runInTransaction(async tx=>{
    await lockRegistry(tx);
    await indexPlacements(tx,revision,true);
  },{isolationLevel:"Serializable"});
  const placements=extractMediaPlacements(revision);
  const urls=[...new Set(placements.map(p=>p.sourceUrl))].filter(url=>Buffer.byteLength(url,"utf8")<=2048);
  const assets=urls.length?await prisma.mediaAsset.findMany({where:{url:{in:urls}}}):[];
  const exact=new Map(assets.map(a=>[a.url,a]));
  return placements.map(p=>{
    const a=exact.get(p.sourceUrl);
    return {...p,newsId:String(revision.newsId),version:revision.version,
      assetId:a?.status==="ACTIVE"&&a.verified&&(!p.sourcePublicId||p.sourcePublicId===a.publicId)&&
        (p.expectedAssetId===undefined||p.expectedAssetId===a.id)?a.id:null};
  });
}

const assetKey=(publicId:string)=>({provider_publicId:{provider:PROVIDER,publicId}});
function verifiedUpload(asset:MediaAsset,actorId:string): UploadResult {
  if (asset.verifiedBy!==actorId) throw new MediaRegistryError(400,"Invalid upload token actor");
  if (asset.status!=="ACTIVE" || !asset.verified) unavailable(asset);
  return {assetId:asset.id,publicId:asset.publicId,secureUrl:asset.url,format:asset.format,bytes:asset.byteSize,createdAt:asset.createdAt};
}
export async function existingEditorialUpload(publicId:string,actorId:string) {
  const asset=await prisma.mediaAsset.findUnique({where:assetKey(publicId)});
  return asset?verifiedUpload(asset,actorId):null;
}

function exactUses(a: MediaAsset): Prisma.NewsMediaReferenceWhereInput {
  return {OR:[{assetId:a.id},{sourceUrlHash:hash(a.url),sourceUrl:a.url},{sourcePublicId:a.publicId}]};
}
async function hasCatalogUses(tx:Client,a:MediaAsset) {
  return (await tx.productImage.count({where:{OR:[{imageUrl:a.url},{publicId:a.publicId}]}}))>0 ||
    (await tx.dosageForm.count({where:{OR:[{iconUrl:a.url},{iconPublicId:a.publicId}]}}))>0;
}

/** Check under the same registry lock used by revision and catalog writes.
 * An unindexed old revision or unresolved same-host alias defeats proof that
 * a verified asset is unused, so fail closed instead of guessing an identity. */
async function assertUnused(tx:Client,a:MediaAsset,strict=true) {
  if (await tx.newsMediaReference.count({where:exactUses(a)}) || await hasCatalogUses(tx,a)) {
    throw new MediaRegistryError(409,"Media asset is referenced by a story revision or catalog item");
  }
  if (!strict) {
    // Unverified invalid uploads normally have freshly generated IDs; even
    // then, preserve a pre-index source that explicitly mentions the object.
    const encodedId=encodeURIComponent(a.publicId), encodedUrl=encodeURIComponent(a.url);
    const [{present}]=await tx.$queryRaw<{present:boolean}[]>`SELECT EXISTS (
      SELECT 1 FROM public.news_revisions r WHERE NOT r.media_references_indexed
      AND (r.thumbnail_url=${a.url} OR r.thumbnail_public_id=${a.publicId}
        OR strpos(coalesce(r.content,''),${a.publicId})>0 OR strpos(coalesce(r.content,''),${encodedId})>0
        OR strpos(coalesce(r.content,''),${a.url})>0 OR strpos(coalesce(r.content,''),${encodedUrl})>0
        OR strpos(r.gallery::text,${a.publicId})>0 OR strpos(r.gallery::text,${a.url})>0)) AS present`;
    if (present) throw new MediaRegistryError(409,"A legacy revision may reference the invalid upload");
  }
  if (strict) {
    if (await tx.newsRevision.count({where:{mediaReferencesIndexed:false}})) {
      throw new MediaRegistryError(409,"Legacy media inventory is incomplete; index all saved revisions before deletion");
    }
    const sourceHost=host(a.url);
    if (sourceHost && await tx.newsMediaReference.count({where:{assetId:null,sourceHost}})) {
      throw new MediaRegistryError(409,"Unresolved same-host media URLs may reference this object; review the inventory before deletion");
    }
  }
}
function toDto(a: MediaAsset & {_count:{references:number}}): EditorialMediaAsset {
  return {id:a.id,provider:a.provider,resourceType:a.resourceType,publicId:a.publicId,url:a.url,format:a.format,
    byteSize:a.byteSize,rights:a.rights,credit:a.credit,verified:a.verified,status:a.status,
    createdAt:a.createdAt.toISOString(),updatedAt:a.updatedAt.toISOString(),usageCount:a._count.references};
}
const counted={_count:{select:{references:true}}} as const;
type InvalidUpload={status:number;message:string};

/** Provider metadata/bytes were checked before entering this DB-only function.
 * On a concurrent retry check the record again BEFORE any cleanup. Invalid
 * uploads reserve a non-active tombstone before a provider destruction call,
 * so a racing successful verification cannot register an object being deleted. */
export async function registerEditorialUpload(result:UploadResult,actorId:string,invalid?:InvalidUpload):Promise<UploadResult> {
  const safeUrl=(()=>{try{const u=new URL(result.secureUrl);return u.protocol==="https:"&&!u.username&&!u.password;}catch{return false;}})();
  if (!safeUrl || !host(result.secureUrl) ||
      Buffer.byteLength(result.secureUrl,"utf8")>2048 || !result.publicId) {
    throw new MediaRegistryError(502,"Storage returned an invalid media identity");
  }
  const outcome=await runInTransaction(async tx=>{
    await lockRegistry(tx);
    const prior=await tx.mediaAsset.findUnique({where:assetKey(result.publicId)});
    if(prior) return {upload:verifiedUpload(prior,actorId),cleanup:null};
    if(await tx.mediaAsset.findUnique({where:{url:result.secureUrl}})) {
      throw new MediaRegistryError(409,"Storage URL already belongs to another asset");
    }
    let asset=await tx.mediaAsset.create({data:{provider:PROVIDER,publicId:result.publicId,resourceType:"image",
      url:result.secureUrl,format:invalid?"unverified":result.format,byteSize:Math.min(2147483647,Math.max(0,Math.trunc(result.bytes)||0)),
      verified:!invalid,verifiedBy:actorId,status:invalid?"DELETING":"ACTIVE"}});
    if (invalid) {
      // A newly signed invalid object is not a verified asset. Even so, do not
      // destroy one already referenced by an indexed placement or catalog item.
      try { await assertUnused(tx,asset,false); }
      catch(err) {
        if (!(err instanceof MediaRegistryError)) throw err;
        asset=await tx.mediaAsset.update({where:{id:asset.id},data:{status:"DELETE_FAILED"}});
        return {upload:null,cleanup:null,blocked:true};
      }
      return {upload:null,cleanup:asset};
    }
    // Preserve old unresolved URL occurrences. Only an exact verified URL
    // and matching/no explicit cover ID can establish a link.
    await tx.newsMediaReference.updateMany({
      where:{assetId:null,sourceUrlHash:hash(asset.url),sourceUrl:asset.url,OR:[{sourcePublicId:null},{sourcePublicId:asset.publicId}]},
      data:{assetId:asset.id},
    });
    return {upload:verifiedUpload(asset,actorId),cleanup:null};
  },{isolationLevel:"Serializable"});
  if (outcome.upload) return outcome.upload;
  if (outcome.blocked) throw new MediaRegistryError(409,"Invalid upload is already referenced; cleanup blocked");
  if (!outcome.cleanup || !invalid) throw new MediaRegistryError(409,"Upload did not become an active asset");
  await destroyTombstone(outcome.cleanup);
  throw new MediaRegistryError(invalid.status,invalid.message);
}

async function destroyTombstone(asset:MediaAsset) {
  try {
    await storageAdapter.destroy(asset.publicId,"image");
  } catch {
    await prisma.mediaAsset.update({where:{id:asset.id},data:{status:"DELETE_FAILED"}});
    throw new MediaRegistryError(502,"Storage deletion failed; asset is unavailable until cleanup is retried");
  }
  return prisma.mediaAsset.update({where:{id:asset.id},data:{status:"DELETED"},include:counted});
}

export const editorialMediaRegistry = {
  async list(q:EditorialMediaSearch) {
    const rows=await prisma.mediaAsset.findMany({
      where:{status:q.status??"ACTIVE",...(q.cursor?{id:{gt:q.cursor}}:{}),
        ...(q.q?{OR:[{publicId:{contains:q.q,mode:"insensitive"}},{url:{contains:q.q,mode:"insensitive"}},{rights:{contains:q.q,mode:"insensitive"}},{credit:{contains:q.q,mode:"insensitive"}}]}:{})},
      orderBy:{id:"asc"},take:q.limit+1,include:counted,
    });
    const data=rows.slice(0,q.limit);
    return {data:data.map(toDto),nextCursor:rows.length>q.limit?data.at(-1)!.id:null};
  },
  async get(id:string) {
    const row=await prisma.mediaAsset.findUnique({where:{id},include:counted});
    if(!row)throw new MediaRegistryError(404,"Media asset not found");
    return toDto(row);
  },
  async usage(id:string,q:EditorialMediaPage) {
    const a=await prisma.mediaAsset.findUnique({where:{id}});
    if(!a)throw new MediaRegistryError(404,"Media asset not found");
    const rows=await prisma.newsMediaReference.findMany({
      where:{...exactUses(a),...(q.cursor?{id:{gt:q.cursor}}:{})},
      orderBy:{id:"asc"},take:q.limit+1,
      select:{id:true,newsId:true,version:true,placement:true,ordinal:true,assetId:true,sourceUrl:true,revision:{select:{title:true,status:true,news:{select:{publicationStatus:true,liveRevisionVersion:true,deletedAt:true}}}}},
    });
    const data=rows.slice(0,q.limit);
    return {data:data.map(r=>({id:r.id,newsId:String(r.newsId),version:r.version,placement:r.placement,ordinal:r.ordinal,title:r.revision.title,
      resolved:r.assetId===id,sourceUrl:r.sourceUrl,reviewState:r.revision.status,isLive:r.revision.news.deletedAt===null&&r.revision.news.publicationStatus==="PUBLISHED"&&r.revision.news.liveRevisionVersion===r.version,
      storyDeleted:r.revision.news.deletedAt!==null})),nextCursor:rows.length>q.limit?data.at(-1)!.id:null};
  },
  async update(id:string,input:EditorialMediaMetadata) {
    return runInTransaction(async tx=>{
      await lockRegistry(tx);
      const a=await tx.mediaAsset.findUnique({where:{id}});
      if(!a)throw new MediaRegistryError(404,"Media asset not found");
      if(a.status!=="ACTIVE")unavailable(a);
      return toDto(await tx.mediaAsset.update({where:{id},data:input,include:counted}));
    },{isolationLevel:"Serializable"});
  },
  async delete(id:string) {
    const outcome=await runInTransaction(async tx=>{
      await lockRegistry(tx);
      const a=await tx.mediaAsset.findUnique({where:{id},include:counted});
      if(!a)throw new MediaRegistryError(404,"Media asset not found");
      if(a.status==="DELETED")return {already:a,cleanup:null};
      if(a.status==="DELETING")throw new MediaRegistryError(409,"Deletion already pending; reconcile an interrupted operation before retrying");
      await assertUnused(tx,a);
      return {already:null,cleanup:await tx.mediaAsset.update({where:{id},data:{status:"DELETING"}})};
    },{isolationLevel:"Serializable"});
    if(outcome.already)return toDto(outcome.already);
    return toDto(await destroyTombstone(outcome.cleanup!));
  },
};
