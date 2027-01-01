import { makeApi } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema, isoDateStringSchema } from "../common";

export const contactDeliveryIdSchema = z
  .string()
  .regex(/^[1-9][0-9]{0,18}$/)
  .refine(
    (value) =>
      /^[1-9][0-9]{0,18}$/.test(value) && BigInt(value) <= 9223372036854775807n,
    "Invalid contact submission ID",
  );
export const contactDeliveryStatusSchema = z.enum([
  "PENDING",
  "SENDING",
  "SENT",
  "FAILED",
  "NEEDS_REVIEW",
  "BLOCKED",
]);
const attemptOutcome = z.enum([
  "CLAIMED",
  "ACCEPTED",
  "RETRYABLE",
  "FAILED",
  "AMBIGUOUS",
]);
const resolutionOutcome = z.enum([
  "CONFIRMED_ACCEPTED",
  "CONFIRMED_NOT_ACCEPTED",
]);
export const contactDeliveryReconcileSchema = z
  .object({
    outcome: resolutionOutcome,
    expectedStatus: z.enum(["FAILED", "NEEDS_REVIEW", "BLOCKED"]),
    expectedAttemptCount: z.number().int().min(0).max(6),
  })
  .strict();
export const contactDeliveryWorkerResponseSchema = z.object({
  outcome: z.enum([
    "disabled",
    "idle",
    "accepted",
    "retry",
    "failed",
    "needs_review",
    "stale",
  ]),
  expired: z.number().int().nonnegative(),
  blocked: z.number().int().nonnegative(),
});
export const contactDeliveryStatusDtoSchema = z.object({
  submissionId: contactDeliveryIdSchema,
  messageId: z.string(),
  status: contactDeliveryStatusSchema,
  attempts: z.number().int().nonnegative(),
  attemptLimit: z.number().int().positive(),
  nextAttemptAt: isoDateStringSchema,
  acceptedAt: isoDateStringSchema.nullable(),
  safeCode: z.string().nullable(),
  history: z.array(
    z.object({
      attemptNumber: z.number().int().positive(),
      outcome: attemptOutcome,
      safeCode: z.string().nullable(),
      startedAt: isoDateStringSchema,
      finishedAt: isoDateStringSchema.nullable(),
    }),
  ),
  resolutions: z.array(
    z.object({
      actorId: z.string().uuid(),
      outcome: resolutionOutcome,
      previousStatus: contactDeliveryStatusSchema,
      previousAttemptCount: z.number().int().nonnegative(),
      resolvedAt: isoDateStringSchema,
    }),
  ),
});
export const contactDeliveryListQuerySchema = z.object({
  status: contactDeliveryStatusSchema.default("NEEDS_REVIEW"),
  page: z.coerce.number().int().min(1).max(100000).default(1),
});
export const contactDeliveryListDtoSchema = z.object({
  data: z.array(
    contactDeliveryStatusDtoSchema.omit({ history: true, resolutions: true }),
  ),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});
export const contactDeliveryAdminApi = makeApi([
  {
    method: "get",
    path: "/api/v1/admin/contact-delivery",
    alias: "listContactDeliveries",
    parameters: [
      {
        name: "status",
        type: "Query",
        schema: contactDeliveryStatusSchema.optional(),
      },
      {
        name: "page",
        type: "Query",
        schema: z.number().int().positive().optional(),
      },
    ],
    response: dataResponseSchema(contactDeliveryListDtoSchema),
  },
  {
    method: "get",
    path: "/api/v1/admin/contact-delivery/:id",
    alias: "getContactDeliveryStatus",
    parameters: [{ name: "id", type: "Path", schema: contactDeliveryIdSchema }],
    response: dataResponseSchema(contactDeliveryStatusDtoSchema),
  },
  {
    method: "post",
    path: "/api/v1/admin/contact-delivery/:id/reconcile",
    alias: "reconcileContactDelivery",
    parameters: [
      { name: "id", type: "Path", schema: contactDeliveryIdSchema },
      { name: "body", type: "Body", schema: contactDeliveryReconcileSchema },
    ],
    response: dataResponseSchema(z.object({ reconciled: z.literal(true) })),
  },
]);
