import { makeApi } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema, isoDateStringSchema } from "../common";
import { publicAccountStatusSchema } from "./auth";

export const publicAccountDecisionSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED"]),
}).strict();
export const publicAccountReviewItemSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  email: z.string().email(),
  emailVerifiedAt: isoDateStringSchema.nullable(),
  status: publicAccountStatusSchema,
  createdAt: isoDateStringSchema,
  decision: z.object({
    actorId: z.string().uuid(),
    status: z.enum(["APPROVED", "REJECTED"]),
    decidedAt: isoDateStringSchema,
  }).nullable(),
});
export type PublicAccountReviewItem = z.infer<typeof publicAccountReviewItemSchema>;
export const publicAccountListQuerySchema = z.object({
  status: publicAccountStatusSchema.default("PENDING"),
  page: z.coerce.number().int().min(1).max(100000).default(1),
});
export const publicAccountListResponseSchema = z.object({
  data: z.array(publicAccountReviewItemSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});
export const publicAccountDetailsSchema = z.object({
  id: z.string().uuid(), name: z.string(), email: z.string().email(),
});
export const publicAccountsApi = makeApi([
  { method: "get", path: "/api/v1/admin/public-accounts", alias: "listPublicAccounts",
    parameters: [
      {name:"status",type:"Query",schema:publicAccountStatusSchema},
      {name:"page",type:"Query",schema:z.number().int().positive()},
    ],
    response: dataResponseSchema(publicAccountListResponseSchema) },
  { method: "post", path: "/api/v1/admin/public-accounts/:id/decision", alias: "decidePublicAccount",
    parameters: [
      {name:"id",type:"Path",schema:z.string().uuid()},
      {name:"body",type:"Body",schema:publicAccountDecisionSchema},
    ],
    response: dataResponseSchema(publicAccountReviewItemSchema) },
  { method:"get",path:"/api/v1/auth/public-account",alias:"getPublicAccount",
    response:dataResponseSchema(publicAccountDetailsSchema) },
]);
