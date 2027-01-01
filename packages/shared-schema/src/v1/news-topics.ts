import { makeApi } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema } from "../common";

export const newsTopicIdSchema = z.string().uuid();
export const newsTopicIdsSchema = z.array(newsTopicIdSchema).max(50)
  .transform(ids => [...new Set(ids)]).refine(ids => ids.length <= 10, "Choose at most ten topics");
export const newsTopicNameSchema = z.string().trim().min(1).max(120)
  .refine(name => !/[\u0000-\u001f\u007f]/.test(name), "Use a single-line topic name");
export const newsTopicSlugSchema = z.string().trim().min(1).max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).refine(slug => !/^\d+$/.test(slug), "Choose a nonnumeric slug");
export const publicNewsTopicSchema = z.object({ slug:newsTopicSlugSchema, name:newsTopicNameSchema }).strict();
export const newsTopicDtoSchema = publicNewsTopicSchema.extend({
  id: newsTopicIdSchema, isActive:z.boolean(), version:z.number().int().nonnegative(),
}).strict();
export const createNewsTopicSchema = publicNewsTopicSchema.extend({isActive:z.boolean().default(true)}).strict();
export const updateNewsTopicSchema = z.object({
  name:newsTopicNameSchema, isActive:z.boolean(), expectedVersion:z.number().int().min(0).max(2147483646)
}).strict();
export const newsTopicListQuerySchema=z.object({
  page:z.coerce.number().int().min(1).max(1000).default(1),
  pageSize:z.coerce.number().int().min(1).max(100).default(20),
  q:z.string().trim().max(120).optional(), status:z.enum(["active","all"]).default("active")
}).strict();
export const newsTopicListResponseSchema=z.object({data:z.array(newsTopicDtoSchema),
  meta:z.object({page:z.number().int().positive(),pageSize:z.number().int().positive(),total:z.number().int().nonnegative()})}).strict();
const query=newsTopicListQuerySchema.shape;
export const newsTopicsApi=makeApi([
  {method:"get",path:"/api/v1/admin/news/topics",alias:"listNewsTopics",parameters:[
    {name:"page",type:"Query",schema:query.page},{name:"pageSize",type:"Query",schema:query.pageSize},
    {name:"q",type:"Query",schema:query.q},{name:"status",type:"Query",schema:query.status}
  ],response:newsTopicListResponseSchema},
  {method:"post",path:"/api/v1/admin/news/topics",alias:"createNewsTopic",
    parameters:[{name:"body",type:"Body",schema:createNewsTopicSchema}],response:dataResponseSchema(newsTopicDtoSchema)},
  {method:"put",path:"/api/v1/admin/news/topics/:id",alias:"updateNewsTopic",
    parameters:[{name:"id",type:"Path",schema:newsTopicIdSchema},{name:"body",type:"Body",schema:updateNewsTopicSchema}],response:dataResponseSchema(newsTopicDtoSchema)},
]);
export type NewsTopicDto=z.infer<typeof newsTopicDtoSchema>;
export type PublicNewsTopic=z.infer<typeof publicNewsTopicSchema>;
export type CreateNewsTopic=z.infer<typeof createNewsTopicSchema>;
export type UpdateNewsTopic=z.infer<typeof updateNewsTopicSchema>;
export type NewsTopicListQuery=z.infer<typeof newsTopicListQuerySchema>;

export const publicNewsTopicListQuerySchema=z.object({
  page:z.coerce.number().int().min(1).max(1000).default(1),
  pageSize:z.coerce.number().int().min(1).max(100).default(12),
}).strict();
export const publicNewsTopicListResponseSchema=z.object({
  data:z.array(publicNewsTopicSchema),meta:z.object({page:z.number().int().positive(),
    pageSize:z.number().int().positive(),total:z.number().int().nonnegative()}),
}).strict();
export const publicTopicEligibilityQuerySchema=z.object({
  slugs:z.string().min(1).max(809).transform(raw=>raw.split(","))
    .pipe(z.array(newsTopicSlugSchema).min(1).max(10))
    .transform(slugs=>[...new Set(slugs)]),
}).strict();
export const publicTopicEligibilityResponseSchema=z.object({
  data:z.array(newsTopicSlugSchema).max(10),
}).strict();
export type PublicNewsTopicListQuery=z.infer<typeof publicNewsTopicListQuerySchema>;
