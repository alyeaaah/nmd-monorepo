import type { CreateNewsTopic, UpdateNewsTopic, NewsTopicDto, NewsTopicListQuery } from "@repo/shared-schema";
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../config/prisma";
import { runInTransaction } from "../../../config/transaction";
import { resolveAuthContextForUserId } from "../../../middlewares/require-auth";
import type { SessionClaims } from "../auth/session";

export class NewsTopicError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}
export const topicSelect = { id:true, slug:true, name:true, isActive:true, version:true } satisfies Prisma.NewsTopicSelect;
export type TopicSnapshot = { topicId:string; slug:string; name:string };
export const topicAssignmentSelect={ topicId:true, slug:true, name:true } satisfies Prisma.NewsRevisionTopicSelect;
export const topicAssignmentRelation={ select:topicAssignmentSelect, orderBy:{slug:"asc" as const} };

export function normalizeTopicName(input:string):string {
  const value=input.normalize("NFKC").trim().replace(/\s+/gu," ").toLowerCase();
  if(!value || value.length>240)throw new NewsTopicError(400,"Invalid normalized topic name");
  return value;
}

async function requirePublisher(tx:Prisma.TransactionClient,session:SessionClaims) {
  await tx.$queryRaw`SELECT epoch FROM public.authz_state WHERE id=1 FOR SHARE`;
  const auth=await resolveAuthContextForUserId(session.userId,tx);
  if(!session.interactive||!auth?.staffEligible||auth.user.tokenVersion!==session.ver||
    !["credentials","google"].includes(auth.user.authProvider)||!auth.permissions.includes("news.publish"))
    throw new NewsTopicError(403,"An eligible human publishing editor is required");
}

/** Lock in stable order, fail closed for unknown or deactivated topic IDs. */
export async function resolveTopicAssignments(tx:Prisma.TransactionClient,ids:readonly string[]):Promise<TopicSnapshot[]> {
  const unique=[...new Set(ids)].sort();
  if(unique.length>10)throw new NewsTopicError(400,"Choose at most ten topics");
  if(!unique.length)return [];
  const rows=await tx.$queryRaw<Array<{id:string;slug:string;name:string;is_active:boolean}>>`
    SELECT id,slug,name,is_active FROM public.news_topics
    WHERE id IN (${Prisma.join(unique.map(id=>Prisma.sql`${id}::uuid`))})
    ORDER BY id FOR SHARE
  `;
  if(rows.length!==unique.length||rows.some(row=>!row.is_active))
    throw new NewsTopicError(409,"All assigned topics must be active; reload and choose again");
  return rows.map(row=>({topicId:row.id,slug:row.slug,name:row.name}));
}

export const newsTopicsService={
  async list(query:NewsTopicListQuery){
    const where:Prisma.NewsTopicWhereInput={
      ...(query.status==="active"?{isActive:true}:{}),
      ...(query.q?{OR:[{name:{contains:query.q,mode:"insensitive"}},{slug:{contains:query.q,mode:"insensitive"}}]}:{})
    };
    return prisma.$transaction(async tx=>{
      const data=await tx.newsTopic.findMany({where,select:topicSelect,orderBy:[{name:"asc"},{id:"asc"}],
        skip:(query.page-1)*query.pageSize,take:query.pageSize});
      const total=await tx.newsTopic.count({where});
      return {data,meta:{page:query.page,pageSize:query.pageSize,total}};
    },{isolationLevel:"RepeatableRead"});
  },
  async create(input:CreateNewsTopic,session:SessionClaims):Promise<NewsTopicDto>{
    return runInTransaction(async tx=>{
      await requirePublisher(tx,session);
      const [topic]=await tx.$queryRaw<NewsTopicDto[]>`
        INSERT INTO public.news_topics (slug,name,normalized_name,is_active)
        VALUES (${input.slug},${input.name},${normalizeTopicName(input.name)},${input.isActive})
        ON CONFLICT DO NOTHING
        RETURNING id,slug,name,is_active AS "isActive",version
      `;
      if(!topic)throw new NewsTopicError(409,"Topic slug or name is already in use");
      return topic;
    });
  },
  async update(id:string,input:UpdateNewsTopic,session:SessionClaims):Promise<NewsTopicDto>{
    try {
      return await runInTransaction(async tx=>{
        await requirePublisher(tx,session);
        const updated=await tx.newsTopic.updateMany({where:{id,version:input.expectedVersion},
          data:{name:input.name,normalizedName:normalizeTopicName(input.name),isActive:input.isActive,
            version:{increment:1},updatedAt:new Date()}});
        if(updated.count!==1)throw new NewsTopicError(409,"Topic changed; reload before retrying");
        const topic=await tx.newsTopic.findUnique({where:{id},select:topicSelect});
        if(!topic)throw new NewsTopicError(409,"Topic changed; reload before retrying");
        return topic;
      });
    }catch(error){
      if(error instanceof Prisma.PrismaClientKnownRequestError&&error.code==="P2002")
        throw new NewsTopicError(409,"Topic name is already in use");
      throw error;
    }
  },
};
