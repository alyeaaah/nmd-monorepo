import { makeApi } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema, isoDateStringSchema } from "../common";
import { hcpProfessionalTitleSchema } from "./hcp-profile";

export const hcpRequestIdSchema = z.string().uuid();
export const hcpRequestStatusSchema = z.enum([
  "pending",
  "verified",
  "rejected",
]);

export const hcpRequestListQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  status: hcpRequestStatusSchema.optional(),
  /** Only requests submitted at or after this time (dashboard date range). */
  createdFrom: isoDateStringSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const hcpRequestDtoSchema = z.object({
  id: hcpRequestIdSchema,
  userId: z.string().uuid(),
  fullName: z.string(),
  email: z.string().email(),
  professionalTitle: hcpProfessionalTitleSchema,
  specialists: z.array(z.string()),
  licenseNumber: z.string(),
  phone: z.string().nullable(),
  institution: z.string(),
  country: z.string(),
  fullAddress: z.string().nullable(),
  status: hcpRequestStatusSchema,
  submittedAt: isoDateStringSchema,
  verifiedAt: isoDateStringSchema.nullable(),
  rejectedAt: isoDateStringSchema.nullable(),
  rejectionReason: z.string().nullable(),
  accountCreatedAt: isoDateStringSchema,
});

export const hcpRequestSummarySchema = z.object({
  pending: z.number().int().min(0),
  verified: z.number().int().min(0),
  rejected: z.number().int().min(0),
});

export const hcpRequestCounterSchema = z.object({
  pending: z.number().int().min(0),
});

export const hcpRequestListResponseSchema = z.object({
  data: z.array(hcpRequestDtoSchema),
  meta: z.object({
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: z.number().int().min(0),
  }),
  summary: hcpRequestSummarySchema,
});

export const decideHcpRequestSchema = z
  .object({
    status: z.enum(["verified", "rejected"]),
    reason: z.string().trim().max(1000).nullable().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.status === "rejected" && !value.reason) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["reason"],
        message: "Rejection reason is required",
      });
    }
  });

export const hcpRequestsApi = makeApi([
  {
    method: "get",
    path: "/api/v1/admin/hcp-requests",
    alias: "listHcpRequests",
    response: hcpRequestListResponseSchema,
  },
  {
    method: "get",
    path: "/api/v1/admin/hcp-requests/counter",
    alias: "getHcpRequestCounter",
    response: dataResponseSchema(hcpRequestCounterSchema),
  },
  {
    method: "get",
    path: "/api/v1/admin/hcp-requests/:id",
    alias: "getHcpRequest",
    response: dataResponseSchema(hcpRequestDtoSchema),
  },
  {
    method: "patch",
    path: "/api/v1/admin/hcp-requests/:id/decision",
    alias: "decideHcpRequest",
    parameters: [
      { name: "body", type: "Body", schema: decideHcpRequestSchema },
    ],
    response: dataResponseSchema(hcpRequestDtoSchema),
  },
]);

export type HcpRequestDto = z.infer<typeof hcpRequestDtoSchema>;
export type HcpRequestStatus = z.infer<typeof hcpRequestStatusSchema>;
export type HcpRequestCounter = z.infer<typeof hcpRequestCounterSchema>;
export type HcpRequestListQuery = z.infer<typeof hcpRequestListQuerySchema>;
export type HcpRequestSummary = z.infer<typeof hcpRequestSummarySchema>;
export type DecideHcpRequest = z.infer<typeof decideHcpRequestSchema>;
