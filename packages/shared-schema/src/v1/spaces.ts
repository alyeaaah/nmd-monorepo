import { makeApi } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema, isoDateStringSchema } from "../common";

export const spaceIdSchema = z.string().uuid();
export const spaceAccessTypeSchema = z.enum([
  "open",
  "request-to-join",
  "invitation-only",
]);
export const spaceStatusSchema = z.enum(["active", "inactive"]);
export const spaceMembershipStatusSchema = z.enum([
  "pending",
  "invited",
  "active",
  "rejected",
  "removed",
]);

export const spaceInputSchema = z.object({
  name: z.string().trim().min(1).max(160),
  slug: z
    .string()
    .trim()
    .min(1)
    .max(180)
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Use lowercase letters, numbers and hyphens",
    ),
  description: z.string().trim().min(1).max(3000),
  thumbnailUrl: z.string().url(),
  thumbnailPublicId: z.string().trim().max(255).nullable().optional(),
  accessType: spaceAccessTypeSchema,
  status: spaceStatusSchema,
});

export const spaceListQuerySchema = z.object({
  q: z.string().trim().max(160).optional(),
  accessType: spaceAccessTypeSchema.optional(),
  status: spaceStatusSchema.optional(),
  /**
   * Only count join requests made at or after this time in
   * `pendingRequestCount` (dashboard date range).
   */
  requestedFrom: isoDateStringSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const spaceDtoSchema = spaceInputSchema.extend({
  id: spaceIdSchema,
  activeMemberCount: z.number().int().min(0),
  pendingRequestCount: z.number().int().min(0),
  createdAt: isoDateStringSchema,
  updatedAt: isoDateStringSchema,
});

export const spaceListResponseSchema = z.object({
  data: z.array(spaceDtoSchema),
  meta: z.object({
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: z.number().int().min(0),
  }),
});

export const spaceMemberListQuerySchema = z.object({
  q: z.string().trim().max(160).optional(),
  status: z.enum(["member", "active", "pending", "invited"]).default("member"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const spaceMemberDtoSchema = z.object({
  membershipId: spaceIdSchema,
  userId: spaceIdSchema,
  fullName: z.string(),
  email: z.string().email(),
  professionalTitle: z.string().nullable(),
  specialists: z.array(z.string()),
  licenseNumber: z.string().nullable(),
  institution: z.string().nullable(),
  phone: z.string().nullable(),
  country: z.string().nullable(),
  fullAddress: z.string().nullable(),
  status: spaceMembershipStatusSchema,
  source: z.enum(["open-join", "join-request", "invitation"]),
  accountCreatedAt: isoDateStringSchema,
  createdAt: isoDateStringSchema,
  joinedAt: isoDateStringSchema.nullable(),
});

export const spaceMemberListResponseSchema = z.object({
  data: z.array(spaceMemberDtoSchema),
  meta: z.object({
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: z.number().int().min(0),
  }),
});

export const hcpSpaceJoinStatusSchema = z.enum([
  "not-joined",
  "invited",
  "pending",
  "active",
  "rejected",
]);

export const hcpSpaceListQuerySchema = z.object({
  q: z.string().trim().max(160).optional(),
  accessType: spaceAccessTypeSchema.optional(),
  joinStatus: hcpSpaceJoinStatusSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(30).default(9),
});

export const hcpSpaceListItemDtoSchema = z.object({
  id: spaceIdSchema,
  name: z.string(),
  slug: z.string(),
  description: z.string(),
  thumbnailUrl: z.string().url(),
  accessType: spaceAccessTypeSchema,
  activeMemberCount: z.number().int().min(0),
  joinStatus: hcpSpaceJoinStatusSchema,
  rejectionReason: z.string().nullable(),
});

export const hcpSpaceListResponseSchema = z.object({
  data: z.array(hcpSpaceListItemDtoSchema),
  meta: z.object({
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: z.number().int().min(0),
  }),
});

export const spaceCandidateQuerySchema = z.object({
  q: z.string().trim().max(160).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const spaceCandidateDtoSchema = z.object({
  userId: spaceIdSchema,
  fullName: z.string(),
  email: z.string().email(),
  professionalTitle: z.string().nullable(),
  licenseNumber: z.string().nullable(),
  institution: z.string().nullable(),
  phone: z.string().nullable(),
});

export const spaceCandidateListResponseSchema = z.object({
  data: z.array(spaceCandidateDtoSchema),
  meta: z.object({ total: z.number().int().min(0) }),
});

export const inviteSpaceMembersSchema = z.object({
  userIds: z.array(spaceIdSchema).min(1).max(100),
});
export const inviteSpaceMembersResultSchema = z.object({
  invited: z.number().int().min(1),
});

export const decideSpaceMemberSchema = z
  .object({
    decision: z.enum(["approve", "reject"]),
    reason: z.string().trim().max(1000).nullable().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.decision === "reject" && !value.reason) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["reason"],
        message: "Rejection reason is required",
      });
    }
  });

export const removeSpaceMemberSchema = z.object({
  reason: z.string().trim().max(1000).nullable().optional(),
});

export const spacesApi = makeApi([
  {
    method: "get",
    path: "/api/v1/admin/spaces",
    alias: "listSpaces",
    response: spaceListResponseSchema,
  },
  {
    method: "post",
    path: "/api/v1/admin/spaces",
    alias: "createSpace",
    parameters: [{ name: "body", type: "Body", schema: spaceInputSchema }],
    response: dataResponseSchema(spaceDtoSchema),
  },
  {
    method: "get",
    path: "/api/v1/admin/spaces/:id",
    alias: "getSpace",
    response: dataResponseSchema(spaceDtoSchema),
  },
  {
    method: "patch",
    path: "/api/v1/admin/spaces/:id",
    alias: "updateSpace",
    parameters: [{ name: "body", type: "Body", schema: spaceInputSchema }],
    response: dataResponseSchema(spaceDtoSchema),
  },
  {
    method: "delete",
    path: "/api/v1/admin/spaces/:id",
    alias: "deleteSpace",
    response: dataResponseSchema(
      z.object({ id: spaceIdSchema, deleted: z.literal(true) }),
    ),
  },
]);

export type SpaceAccessType = z.infer<typeof spaceAccessTypeSchema>;
export type SpaceStatus = z.infer<typeof spaceStatusSchema>;
export type SpaceInput = z.infer<typeof spaceInputSchema>;
export type SpaceDto = z.infer<typeof spaceDtoSchema>;
export type SpaceListQuery = z.infer<typeof spaceListQuerySchema>;
export type SpaceMemberDto = z.infer<typeof spaceMemberDtoSchema>;
export type SpaceMemberListQuery = z.infer<typeof spaceMemberListQuerySchema>;
export type HcpSpaceJoinStatus = z.infer<typeof hcpSpaceJoinStatusSchema>;
export type HcpSpaceListQuery = z.infer<typeof hcpSpaceListQuerySchema>;
export type HcpSpaceListItemDto = z.infer<typeof hcpSpaceListItemDtoSchema>;
export type SpaceCandidateDto = z.infer<typeof spaceCandidateDtoSchema>;
export type SpaceCandidateQuery = z.infer<typeof spaceCandidateQuerySchema>;
export type InviteSpaceMembers = z.infer<typeof inviteSpaceMembersSchema>;
export type DecideSpaceMember = z.infer<typeof decideSpaceMemberSchema>;
export type RemoveSpaceMember = z.infer<typeof removeSpaceMemberSchema>;
