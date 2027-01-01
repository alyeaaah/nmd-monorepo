import { Prisma } from "../../../generated/prisma/client";
import { resolveAuthContextForUserId } from "../../../middlewares/require-auth";
import type { SessionClaims } from "../auth/session";
import {htmlToPlainText} from "../../../lib/rich-text";
import {decodeStoredRichText,newsAiSourceContextSchema,type NewsAiAssistance,type NewsAiSourceContext} from "@repo/shared-schema";

/** Internal foundation for #99. No provider or route can publish through this module. */
export class NewsAiProvenanceError extends Error {
  constructor(public readonly status: 403 | 409, message: string) { super(message); }
}

/** Call only within the transaction which records/applies a generation. */
export async function requireGenerationAccess(
  tx: Prisma.TransactionClient, session: SessionClaims, newsId: bigint, expectedVersion: number,
) {
  // Match review and withdrawal lock order. Recheck current grants and epoch.
  await tx.$queryRaw`SELECT id FROM public.news WHERE id=${newsId} FOR UPDATE`;
  await tx.$queryRaw`SELECT epoch FROM public.authz_state WHERE id=1 FOR SHARE`;
  const auth=await resolveAuthContextForUserId(session.userId,tx);
  if(!session.interactive || !auth?.staffEligible || auth.user.tokenVersion!==session.ver ||
     !["credentials","google"].includes(auth.user.authProvider) ||
     !auth.permissions.includes("news.generate") || !auth.permissions.includes("news.update")) {
    throw new NewsAiProvenanceError(403,"An active staff member with generation and edit permission is required");
  }
  const latest=await tx.newsRevision.findFirst({
    where:{newsId,news:{deletedAt:null}},orderBy:{version:"desc"},select:{version:true,status:true},
  });
  if(!latest || latest.version!==expectedVersion)
    throw new NewsAiProvenanceError(409,"Working revision changed; reload and retry");
  return {actorId:auth.user.id,revision:latest};
}

export const AI_SUGGESTION_TTL_MS = 24 * 60 * 60 * 1000;

/** Start a private generation audit record. #99 owns idempotent response,
 * provider invocation, validation and explicit apply; this helper has no
 * network access and does not modify the working or published story.
 */
export async function beginAiGeneration(tx:Prisma.TransactionClient,session:SessionClaims,input:{
  newsId:bigint; baseVersion:number; provider:string; model:string; templateVersion:string; requestId:string;
  requestHash?:string;reservedCostMicros?:bigint;
}) {
  const {actorId}=await requireGenerationAccess(tx,session,input.newsId,input.baseVersion);
  const createdAt=new Date();
  return tx.newsAiGeneration.create({data:{
    ...input,requesterId:actorId,createdAt,expiresAt:new Date(createdAt.getTime()+AI_SUGGESTION_TTL_MS),
  }});
}

/** Preserve all accepted origins when a new private revision is manually edited or withdrawn. */
export async function carryAiLineage(tx:Prisma.TransactionClient,newsId:bigint,fromVersion:number,toVersion:number) {
  await tx.$executeRaw`INSERT INTO public.news_ai_revision_sources(news_id,version,generation_id)
    SELECT news_id,${toVersion},generation_id FROM public.news_ai_revision_sources
    WHERE news_id=${newsId} AND version=${fromVersion} ON CONFLICT DO NOTHING`;
}

/**
 * Record acceptance only after a deliberate apply has created a new private
 * DRAFT revision in the same transaction. The caller rolls the whole apply
 * back on failure. It does not modify the revision, approve or publish.
 */
export async function recordAiAcceptance(
  tx:Prisma.TransactionClient, session:SessionClaims, newsId:bigint, generationId:string, newVersion:number, acceptedFields:string[]=[],
) {
  const {actorId,revision}=await requireGenerationAccess(tx,session,newsId,newVersion);
  if(revision.status!=="DRAFT")throw new NewsAiProvenanceError(409,"Acceptance requires a new private revision");
  const acceptedAt=new Date();
  const result=await tx.newsAiGeneration.updateMany({
    where:{id:generationId,newsId,requesterId:actorId,baseVersion:newVersion-1,outcome:"SUCCEEDED",expiresAt:{gt:acceptedAt}},
    data:{outcome:"ACCEPTED",acceptedVersion:newVersion,acceptedAt,acceptedFields,suggestion:Prisma.DbNull},
  });
  if(result.count!==1)throw new NewsAiProvenanceError(409,"Suggestion is unavailable, expired, or belongs to a different revision");
  await carryAiLineage(tx,newsId,newVersion-1,newVersion);
  await tx.newsAiRevisionSource.create({data:{newsId,version:newVersion,generationId}});
}

/** Remove only unused private copy, retaining the minimal generation audit record. */
export async function expireUnusedAiSuggestions(tx:Prisma.TransactionClient,now=new Date()) {
  return tx.newsAiGeneration.updateMany({
    where:{outcome:{in:["PENDING","SUCCEEDED"]},expiresAt:{lte:now}},
    data:{outcome:"EXPIRED",suggestion:Prisma.DbNull,sourceEvidence:Prisma.DbNull},
  });
}

/** Select only accepted metadata in a bounded set of revisions.
 * Never select raw suggestion bytes in staff preview/history.
 */
export async function readAiAssistanceByVersions(
  tx:Pick<Prisma.TransactionClient,"newsAiRevisionSource">,newsId:bigint,versions:number[],
):Promise<Map<number,NewsAiAssistance[]>> {
  const result=new Map<number,NewsAiAssistance[]>();
  if(!versions.length)return result;
  const rows=await tx.newsAiRevisionSource.findMany({
    where:{newsId,version:{in:versions},generation:{outcome:"ACCEPTED"}},
    select:{version:true,generation:{select:{id:true,requesterId:true,baseVersion:true,acceptedVersion:true,provider:true,
      model:true,templateVersion:true,requestId:true,acceptedAt:true}}},
    orderBy:[{version:"asc"},{generationId:"asc"}],
  });
  for(const {version,generation:g} of rows){
    if(!g.acceptedAt || g.acceptedVersion===null)continue;
    const list=result.get(version)??[];
    list.push({generationId:g.id,requesterId:g.requesterId,baseVersion:g.baseVersion,acceptedVersion:g.acceptedVersion,
      provider:g.provider,model:g.model,templateVersion:g.templateVersion,requestId:g.requestId,acceptedAt:g.acceptedAt.toISOString()});
    result.set(version,list);
  }
  return result;
}
export async function readAiAssistance(
  tx:Pick<Prisma.TransactionClient,"newsAiRevisionSource">,newsId:bigint,version:number,
):Promise<NewsAiAssistance[]> {
  return (await readAiAssistanceByVersions(tx,newsId,[version])).get(version)??[];
}


/** Source details for the no-store staff exact-revision preview only. */
export async function readAiSourceContext(
  tx:Pick<Prisma.TransactionClient,"newsAiRevisionSource">,newsId:bigint,version:number,
):Promise<NewsAiSourceContext[]> {
  const rows=await tx.newsAiRevisionSource.findMany({
    where:{newsId,version,generation:{outcome:"ACCEPTED"}},
    select:{generation:{select:{id:true,acceptedVersion:true,acceptedFields:true,sourceEvidence:true,requester:{select:{name:true}},acceptedRevision:{select:{title:true,metaDescription:true,content:true}}}}},
    orderBy:{generationId:"asc"},
  });
  return rows.flatMap(({generation:g})=>{
    const accepted=g.acceptedRevision;
    const values=accepted?{
      ...(g.acceptedFields.includes("title")?{title:accepted.title}:{}),
      ...(g.acceptedFields.includes("summary")?{summary:accepted.metaDescription??""}:{}),
      ...(g.acceptedFields.includes("body")?{body:htmlToPlainText(decodeStoredRichText(accepted.content??""))}:{}),
    }:undefined;
    const result=newsAiSourceContextSchema.safeParse({generationId:g.id,acceptedVersion:g.acceptedVersion,
      acceptedFields:g.acceptedFields,sourceReferences:g.sourceEvidence??[],acceptedValues:values,requesterName:g.requester?.name??null});
    return result.success?[result.data]:[];
  });
}
