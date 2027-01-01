import { createHmac } from "node:crypto";
import { z } from "zod";
import sanitizeHtml from "sanitize-html";
import {
  newsSuggestionDataSchema,newsSuggestionDraftSchema,
  newsSuggestionSourceSchema,type NewsSuggestionData,type GenerateNewsSuggestion,type ApplyNewsSuggestion,
} from "@repo/shared-schema";
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../config/prisma";
import { runInTransaction } from "../../../config/transaction";
import { createDraftGenerator,type DraftRequest } from "../../../lib/draft-generator";
import { createOpenAiDraftProvider } from "../../../lib/openai-draft-provider";
import { htmlToPlainText,sanitizeRichText } from "../../../lib/rich-text";
import type { SessionClaims } from "../auth/session";
import {
  beginAiGeneration,expireUnusedAiSuggestions,recordAiAcceptance,requireGenerationAccess,NewsAiProvenanceError,
} from "./news-ai-provenance";
import { updateNewsInTransaction } from "./news.service";
import { runNewsUtc } from "./news-utc";

export class NewsSuggestionError extends Error {
  constructor(public readonly status:number,message:string){super(message);}
}

type Settings = {
  providerName:string;model:string;hashSecret:string;monthlyBudgetMicros:bigint;reservationMicros:bigint;
  maxRequestsPerMinute:number; maxInputBytes:number;
  generate:ReturnType<typeof createDraftGenerator>;
};
const settingsSchema=z.object({
  AI_DRAFT_PROVIDER_APPROVED:z.literal("true"),
  AI_DRAFT_REQUEST_HASH_SECRET:z.string().min(32),
  AI_DRAFT_MONTHLY_BUDGET_MICROS:z.coerce.number().int().min(20000).max(5000000),
  AI_DRAFT_REQUESTS_PER_MINUTE:z.coerce.number().int().min(1).max(10).default(3),
  AI_DRAFT_MAX_INPUT_BYTES:z.coerce.number().int().min(256).max(64000).default(24000),
});
/** Production is disabled until both provider and operating controls are explicitly enabled. */
function configuredSettings(environment:NodeJS.ProcessEnv):Settings|undefined {
  const s=settingsSchema.safeParse(environment);
  if(!s.success)return;
  const adapter=createOpenAiDraftProvider(environment);
  if(!adapter)return;
  // Conservatively reserve $0.02 per request, including unsuccessful attempts.
  // This estimates an upper bound for short-context Luna input bytes, protocol
  // overhead and capped output under the proposed standard rates. The provider
  // account's separate spending limit is still required before activation.
  return {providerName:"openai",model:"gpt-6-luna",hashSecret:s.data.AI_DRAFT_REQUEST_HASH_SECRET,
    monthlyBudgetMicros:BigInt(s.data.AI_DRAFT_MONTHLY_BUDGET_MICROS),reservationMicros:20000n,
    maxRequestsPerMinute:s.data.AI_DRAFT_REQUESTS_PER_MINUTE,maxInputBytes:s.data.AI_DRAFT_MAX_INPUT_BYTES,
    generate:createDraftGenerator(adapter,environment)};
}

function keyFor(settings:Settings,newsId:bigint,req:GenerateNewsSuggestion) {
  const canonical=JSON.stringify({story:String(newsId),baseVersion:req.baseVersion,brief:req.brief,
    sources:req.sources,fields:[...req.fields].sort()});
  return createHmac("sha256",settings.hashSecret).update(canonical).digest("hex");
}
function plain(value:string) {
  return htmlToPlainText(sanitizeHtml(value,{allowedTags:[],allowedAttributes:{},nonTextTags:["script","style","textarea","option"]}));
}
function bodyHtml(text:string) {
  // The suggestion is plain text, never model-provided markup. Escape each paragraph
  // and serialize once using the same URL-encoded storage format as the CMS.
  const escape=(s:string)=>s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
  const html=text.split(/\n+/).filter(Boolean).map(p=>"<p>"+escape(p)+"</p>").join("");
  return encodeURIComponent(sanitizeRichText(html));
}
function utcMonth(now:Date) {return new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1));}

const privatePayloadSchema=z.object({
  draft:newsSuggestionDraftSchema,
  review:z.object({requiresFactCheck:z.literal(true),missingReferences:z.boolean()}),
}).strict();
type GenerationRow=Prisma.NewsAiGenerationGetPayload<object>;
function readyDto(row:GenerationRow,now:Date):NewsSuggestionData {
  if(row.outcome!=="SUCCEEDED" || row.expiresAt<=now)
    throw new NewsSuggestionError(409,"Suggestion is no longer available");
  const payload=privatePayloadSchema.safeParse(row.suggestion);
  const sources=z.array(newsSuggestionSourceSchema).max(8).safeParse(row.sourceEvidence);
  if(!payload.success || !sources.success)throw new NewsSuggestionError(409,"Suggestion is no longer available");
  return newsSuggestionDataSchema.parse({suggestionId:row.id,newsId:String(row.newsId),baseVersion:row.baseVersion,
    expiresAt:row.expiresAt.toISOString(),draft:payload.data.draft,review:payload.data.review,sourceReferences:sources.data});
}

async function authorizeCurrent(tx:Prisma.TransactionClient,session:SessionClaims,id:bigint) {
  await tx.$queryRaw`SELECT id FROM public.news WHERE id=${id} FOR UPDATE`;
  const current=await tx.newsRevision.findFirst({where:{newsId:id,news:{deletedAt:null}},
    orderBy:{version:"desc"},select:{version:true}});
  if(!current)throw new NewsSuggestionError(404,"Story not found");
  return requireGenerationAccess(tx,session,id,current.version);
}
async function owned(tx:Prisma.TransactionClient,actorId:string,newsId:bigint,suggestionId:string) {
  const row=await tx.newsAiGeneration.findFirst({where:{id:suggestionId,requesterId:actorId,newsId}});
  if(!row)throw new NewsSuggestionError(404,"Suggestion not found");
  return row;
}

// Commit expired payload removal before returning a 409 to the caller.
async function purgeOwnedExpired(tx:Prisma.TransactionClient,row:GenerationRow,now:Date) {
  if(row.expiresAt>now || (row.outcome!=="PENDING" && row.outcome!=="SUCCEEDED"))return false;
  await tx.newsAiGeneration.updateMany({where:{id:row.id,outcome:{in:["PENDING","SUCCEEDED"]},expiresAt:{lte:now}},
    data:{outcome:"EXPIRED",suggestion:Prisma.DbNull,sourceEvidence:Prisma.DbNull}});
  return true;
}

/** Injectable provider seam used only by deterministic fixtures. */
export function createNewsSuggestionService(settings?:Settings) {
  return {
    async generate(newsId:bigint,session:SessionClaims,request:GenerateNewsSuggestion) {
      const input:DraftRequest={brief:request.brief,sources:request.sources,fields:request.fields};
      // Validate the input bound before hashing or reserving provider spend.
      if(Buffer.byteLength(JSON.stringify(input))>(settings?.maxInputBytes??24000))
        throw new NewsSuggestionError(413,"Suggestion request is too large");
      const reservation=await runInTransaction(async tx=>{
        const {actorId}=await requireGenerationAccess(tx,session,newsId,request.baseVersion);
        if(!settings)throw new NewsSuggestionError(503,"AI generation is unavailable");
        const hash=keyFor(settings,newsId,request);
        // Serialize only reservation transactions, not provider HTTP calls.
        // It covers requests across stories/users, budget and duplicate IDs.
        await tx.$queryRaw`SELECT 1::int AS locked FROM pg_advisory_xact_lock(99197001)`;
        const now=new Date();
        await expireUnusedAiSuggestions(tx,now);
        const prior=await tx.newsAiGeneration.findUnique({where:{requesterId_requestId:{requesterId:actorId,requestId:request.requestId}}});
        if(prior){
          if(prior.newsId!==newsId || prior.baseVersion!==request.baseVersion || prior.requestHash!==hash)
            throw new NewsSuggestionError(409,"Request ID was already used with different input");
          if(prior.outcome==="PENDING")throw new NewsSuggestionError(409,"Suggestion request is still pending");
          return {existing:readyDto(prior,now),row:null};
        }
        const recent=await tx.newsAiGeneration.count({where:{requesterId:actorId,createdAt:{gte:new Date(now.getTime()-60000)}}});
        if(recent>=settings.maxRequestsPerMinute)throw new NewsSuggestionError(429,"Generation rate limit reached");
        const month=await tx.newsAiGeneration.aggregate({where:{provider:settings.providerName,createdAt:{gte:utcMonth(now)}},
          _sum:{reservedCostMicros:true}});
        if((month._sum.reservedCostMicros??0n)+settings.reservationMicros>settings.monthlyBudgetMicros)
          throw new NewsSuggestionError(429,"Generation budget limit reached");
        const row=await beginAiGeneration(tx,session,{newsId,baseVersion:request.baseVersion,requestId:request.requestId,
          provider:settings.providerName,model:settings.model,templateVersion:"news-draft-v1",
          requestHash:hash,reservedCostMicros:settings.reservationMicros});
        return {existing:null,row};
      });
      if(reservation.existing)return {data:reservation.existing,replayed:true};
      const row=reservation.row!;
      // External generation is separate from retriable database transaction.
      // No automatic provider retry; every reservation counts even when it fails.
      try {
        const response=await settings!.generate(input);
        if(response.status!=="ok"){
          const status=response.status==="rate_limited"?429:response.status==="disabled"?503:
            response.status==="invalid_input"?400:502;
          throw new NewsSuggestionError(status,"Generation did not produce a valid suggestion");
        }
        const draft=Object.fromEntries(Object.entries(response.draft).map(([k,v])=>{
          if(k==="sourceIds")return [k,v];
          if(typeof v!=="string")return [k,v];
          if(k==="body")return [k,v.split(/\r?\n/).map(plain).filter(Boolean).join("\n")];
          return [k,plain(v)];
        }));
        const parsed=newsSuggestionDraftSchema.safeParse(draft);
        if(!parsed.success || request.fields.some(f=>!parsed.data[f]) ||
           (["title","summary","body"] as const).some(f=>!request.fields.includes(f)&&parsed.data[f]!==undefined) ||
           parsed.data.sourceIds.some(id=>!request.sources.some(s=>s.id===id)) ||
           new Set(parsed.data.sourceIds).size!==parsed.data.sourceIds.length)
          throw new NewsSuggestionError(502,"Generation did not produce a valid suggestion");
        const payload={draft:parsed.data,review:{requiresFactCheck:true as const,missingReferences:parsed.data.sourceIds.length===0}};
        const data=await runInTransaction(async tx=>{
          await requireGenerationAccess(tx,session,newsId,request.baseVersion);
          const saved=await tx.newsAiGeneration.updateMany({where:{id:row.id,outcome:"PENDING",expiresAt:{gt:new Date()}},
            data:{outcome:"SUCCEEDED",suggestion:payload,sourceEvidence:request.sources}});
          if(saved.count!==1)throw new NewsSuggestionError(409,"Suggestion expired or was discarded");
          return readyDto(await tx.newsAiGeneration.findUniqueOrThrow({where:{id:row.id}}),new Date());
        });
        return {data,replayed:false};
      }catch(error){
        // Failure (including changed rights/working revision) retains audit and
        // reservation, but never persists selected excerpts or generated text.
        await prisma.newsAiGeneration.updateMany({where:{id:row.id,outcome:"PENDING"},
          data:{outcome:"FAILED",suggestion:Prisma.DbNull,sourceEvidence:Prisma.DbNull}});
        if(error instanceof NewsSuggestionError || error instanceof NewsAiProvenanceError)throw error;
        throw new NewsSuggestionError(502,"Generation did not produce a valid suggestion");
      }
    },
    async preview(newsId:bigint,session:SessionClaims,suggestionId:string) {
      const result=await runInTransaction(async tx=>{
        const {actorId,revision}=await authorizeCurrent(tx,session,newsId);
        const row=await owned(tx,actorId,newsId,suggestionId);
        const now=new Date();
        if(await purgeOwnedExpired(tx,row,now))return null;
        if(revision.version!==row.baseVersion)throw new NewsSuggestionError(409,"Working revision changed; reload and retry");
        return readyDto(row,now);
      });
      if(!result)throw new NewsSuggestionError(409,"Suggestion is no longer available");
      return result;
    },
    async apply(newsId:bigint,session:SessionClaims,suggestionId:string,request:ApplyNewsSuggestion) {
      const result=await runNewsUtc(async tx=>{
        const {actorId,revision}=await authorizeCurrent(tx,session,newsId);
        const row=await owned(tx,actorId,newsId,suggestionId);
        const fields=[...request.fields].sort();
        if(row.outcome==="ACCEPTED"){
          if(row.baseVersion!==request.expectedRevisionVersion || row.acceptedVersion===null ||
              JSON.stringify([...row.acceptedFields].sort())!==JSON.stringify(fields))
            throw new NewsSuggestionError(409,"Suggestion was applied with different fields or revision");
          return {suggestionId,newsId:String(newsId),revisionVersion:row.acceptedVersion,alreadyApplied:true};
        }
        const now=new Date();
        if(await purgeOwnedExpired(tx,row,now))return null;
        if(revision.version!==request.expectedRevisionVersion || row.baseVersion!==request.expectedRevisionVersion)
          throw new NewsSuggestionError(409,"Working revision changed; reload and retry");
        const {draft}=readyDto(row,now);
        if(fields.some(f=>draft[f]===undefined))throw new NewsSuggestionError(400,"Select fields present in the suggestion");
        const next=await updateNewsInTransaction(tx,newsId,{
          expectedRevisionVersion:request.expectedRevisionVersion,
          ...(fields.includes("title")?{title:draft.title!}:{}),
          ...(fields.includes("summary")?{metaDescription:draft.summary!}:{}),
          ...(fields.includes("body")?{content:bodyHtml(draft.body!)}:{}),
        },actorId);
        const newVersion=next.revisionVersion!;
        await recordAiAcceptance(tx,session,newsId,row.id,newVersion,fields);
        return {suggestionId,newsId:String(newsId),revisionVersion:newVersion,alreadyApplied:false};
      });
      if(!result)throw new NewsSuggestionError(409,"Suggestion is no longer available");
      return result;
    },
    async discard(newsId:bigint,session:SessionClaims,suggestionId:string) {
      return runInTransaction(async tx=>{
        const {actorId}=await authorizeCurrent(tx,session,newsId);
        const row=await owned(tx,actorId,newsId,suggestionId);
        if(row.outcome==="ACCEPTED")throw new NewsSuggestionError(409,"Accepted provenance cannot be discarded");
        if(row.outcome==="PENDING"||row.outcome==="SUCCEEDED"){
          await tx.newsAiGeneration.updateMany({where:{id:row.id,outcome:{in:["PENDING","SUCCEEDED"]}},
            data:{outcome:"DISCARDED",suggestion:Prisma.DbNull,sourceEvidence:Prisma.DbNull}});
        }
        return {suggestionId,status:"discarded" as const};
      });
    },
  };
}

export type NewsSuggestionService=ReturnType<typeof createNewsSuggestionService>;
export const newsSuggestionService=createNewsSuggestionService(configuredSettings(process.env));
