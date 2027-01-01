import { makeApi } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema } from "../common";

export const newsAuthorIdSchema = z.string().uuid();
export const RESERVED_NEWS_AUTHOR_SLUG = "nmdc-ai-desk";
export const newsAuthorSlugSchema = z.string().trim().min(1).max(100)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .refine(value => !/^\d+$/.test(value) && value !== RESERVED_NEWS_AUTHOR_SLUG, "Slug is reserved or numeric-only");
const authorNameSchema = z.string().trim().min(1).max(120)
  .refine(value => !/[\u0000-\u001f\u007f]/.test(value), "Use a single-line display name");
const authorBioSchema = z.string().trim().max(2000)
  .refine(value => !/[\u0000-\u0008\u000b-\u001f\u007f]/.test(value), "Use plain text").nullable();
const authorPhotoSchema = z.string().trim().url().max(2048).refine(value => {
  try { const url = new URL(value); return url.protocol === "https:" && !url.username && !url.password; }
  catch { return false; }
}, "Use an HTTPS photo URL without credentials").nullable();

export const publicNewsAuthorSchema = z.object({
  slug: newsAuthorSlugSchema,
  displayName: authorNameSchema,
  bio: authorBioSchema,
  photoUrl: authorPhotoSchema,
}).strict();
export const newsAuthorDtoSchema = publicNewsAuthorSchema.extend({
  id: newsAuthorIdSchema,
  isPublic: z.boolean(),
  version: z.number().int().nonnegative(),
}).strict();
export const createNewsAuthorSchema = publicNewsAuthorSchema.extend({
  bio: authorBioSchema.optional(),
  photoUrl: authorPhotoSchema.optional(),
  isPublic: z.boolean().default(false),
}).strict();
export const updateNewsAuthorSchema = z.object({
  expectedVersion: z.number().int().min(0).max(2147483646),
  displayName: authorNameSchema,
  bio: authorBioSchema,
  photoUrl: authorPhotoSchema,
  isPublic: z.boolean(),
}).strict();

export const newsAuthorListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
  q: z.string().trim().max(120).optional(),
  status: z.enum(["public","all"]).default("public"),
}).strict();
export const newsAuthorListResponseSchema = z.object({
  data: z.array(newsAuthorDtoSchema),
  meta: z.object({ page: z.number().int().positive(), pageSize: z.number().int().positive(), total: z.number().int().nonnegative() }),
}).strict();

const query = newsAuthorListQuerySchema.shape;
export const newsAuthorsApi = makeApi([
  { method:"get", path:"/api/v1/admin/news/authors", alias:"listNewsAuthors",
    parameters:[
      { name:"page",type:"Query",schema:query.page },
      { name:"pageSize",type:"Query",schema:query.pageSize },
      { name:"q",type:"Query",schema:query.q },
      { name:"status",type:"Query",schema:query.status },
    ], response:newsAuthorListResponseSchema },
  { method:"post", path:"/api/v1/admin/news/authors", alias:"createNewsAuthor",
    parameters:[{name:"body",type:"Body",schema:createNewsAuthorSchema}],response:dataResponseSchema(newsAuthorDtoSchema) },
  { method:"put", path:"/api/v1/admin/news/authors/:id", alias:"updateNewsAuthor",
    parameters:[{name:"id",type:"Path",schema:newsAuthorIdSchema},{name:"body",type:"Body",schema:updateNewsAuthorSchema}],
    response:dataResponseSchema(newsAuthorDtoSchema) },
]);
export type PublicNewsAuthor = z.infer<typeof publicNewsAuthorSchema>;
export type NewsAuthorDto = z.infer<typeof newsAuthorDtoSchema>;
export type CreateNewsAuthor = z.infer<typeof createNewsAuthorSchema>;
export type UpdateNewsAuthor = z.infer<typeof updateNewsAuthorSchema>;
export type NewsAuthorListQuery = z.infer<typeof newsAuthorListQuerySchema>;

export const publicNewsAuthorListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(12),
}).strict();
export const publicNewsAuthorListResponseSchema = z.object({
  data: z.array(publicNewsAuthorSchema),
  meta: z.object({page:z.number().int().positive(),pageSize:z.number().int().positive(),total:z.number().int().nonnegative()}),
}).strict();
export type PublicNewsAuthorListQuery = z.infer<typeof publicNewsAuthorListQuerySchema>;
