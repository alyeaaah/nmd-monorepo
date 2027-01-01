// Historical professional contract; its API routes were retired in #69.
// Retained for archive/rollback and synthetic service tests, not live clients.
import { makeApi } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema, isoDateStringSchema } from "../common";
import { nmdProfessionalTitleSchema } from "./nmd-profile";

export const nmdRequestIdSchema = z.string().uuid();
export const nmdRequestStatusSchema = z.enum([
  "pending",
  "verified",
  "rejected",
]);

export const nmdRequestListQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  status: nmdRequestStatusSchema.optional(),
  /** Only requests submitted at or after this time (dashboard date range). */
  createdFrom: isoDateStringSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const nmdRequestDtoSchema = z.object({
  id: nmdRequestIdSchema,
  userId: z.string().uuid(),
  fullName: z.string(),
  email: z.string().email(),
  professionalTitle: nmdProfessionalTitleSchema,
  specialists: z.array(z.string()),
  licenseNumber: z.string(),
  phone: z.string().nullable(),
  institution: z.string(),
  country: z.string(),
  fullAddress: z.string().nullable(),
  status: nmdRequestStatusSchema,
  submittedAt: isoDateStringSchema,
  verifiedAt: isoDateStringSchema.nullable(),
  rejectedAt: isoDateStringSchema.nullable(),
  rejectionReason: z.string().nullable(),
  accountCreatedAt: isoDateStringSchema,
});

export const nmdRequestSummarySchema = z.object({
  pending: z.number().int().min(0),
  verified: z.number().int().min(0),
  rejected: z.number().int().min(0),
});

export const nmdRequestCounterSchema = z.object({
  pending: z.number().int().min(0),
});

export const nmdRequestListResponseSchema = z.object({
  data: z.array(nmdRequestDtoSchema),
  meta: z.object({
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: z.number().int().min(0),
  }),
  summary: nmdRequestSummarySchema,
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

export const nmdRequestsApi = makeApi([
  {
    method: "get",
    path: "/api/v1/admin/nmd-requests",
    alias: "listHcpRequests",
    response: nmdRequestListResponseSchema,
  },
  {
    method: "get",
    path: "/api/v1/admin/nmd-requests/counter",
    alias: "getHcpRequestCounter",
    response: dataResponseSchema(nmdRequestCounterSchema),
  },
  {
    method: "get",
    path: "/api/v1/admin/nmd-requests/:id",
    alias: "getHcpRequest",
    response: dataResponseSchema(nmdRequestDtoSchema),
  },
  {
    method: "patch",
    path: "/api/v1/admin/nmd-requests/:id/decision",
    alias: "DecideHcpRequest",
    parameters: [
      { name: "body", type: "Body", schema: decideHcpRequestSchema },
    ],
    response: dataResponseSchema(nmdRequestDtoSchema),
  },
]);

export type HcpRequestDto = z.infer<typeof nmdRequestDtoSchema>;
export type HcpRequestStatus = z.infer<typeof nmdRequestStatusSchema>;
export type HcpRequestCounter = z.infer<typeof nmdRequestCounterSchema>;
export type HcpRequestListQuery = z.infer<typeof nmdRequestListQuerySchema>;
export type HcpRequestSummary = z.infer<typeof nmdRequestSummarySchema>;
export type DecideHcpRequest = z.infer<typeof decideHcpRequestSchema>;
