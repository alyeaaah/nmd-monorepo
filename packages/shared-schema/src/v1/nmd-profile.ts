// Historical professional contract; its API routes were retired in #69.
// Retained for archive/rollback and synthetic service tests, not live clients.
import { makeApi } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema, isoDateStringSchema } from "../common";

export const nmdProfessionalTitleSchema = z.enum([
  "Doctor",
  "Nurses and Midwives",
  "Pharmacists",
  "Dentists",
  "Clinical Psychologists and Psychiatrists",
]);

export const nmdSpecialistSchema = z
  .string()
  .trim()
  .min(1)
  .max(80);

export const nmdVerificationStatusSchema = z.enum([
  "not_submitted",
  "pending",
  "verified",
  "rejected",
]);

export const nmdProfileDtoSchema = z.object({
  id: z.string().uuid().nullable(),
  userId: z.string().uuid(),
  fullName: z.string(),
  email: z.string().email(),
  professionalTitle: nmdProfessionalTitleSchema.nullable(),
  specialists: z.array(nmdSpecialistSchema).default([]),
  licenseNumber: z.string().nullable(),
  phone: z.string().nullable(),
  institution: z.string().nullable(),
  country: z.string().nullable(),
  fullAddress: z.string().nullable(),
  verificationStatus: nmdVerificationStatusSchema,
  submittedAt: isoDateStringSchema.nullable(),
  verifiedAt: isoDateStringSchema.nullable(),
  rejectedAt: isoDateStringSchema.nullable(),
  rejectionReason: z.string().nullable(),
  createdAt: isoDateStringSchema.nullable(),
  updatedAt: isoDateStringSchema.nullable(),
});

export const submitHcpProfileRequestSchema = z
  .object({
    professionalTitle: nmdProfessionalTitleSchema,
    specialists: z.array(nmdSpecialistSchema).max(3).default([]),
    licenseNumber: z.string().trim().min(1).max(120),
    phone: z.string().trim().max(64).nullable().optional(),
    institution: z.string().trim().min(1).max(255),
    country: z.string().trim().min(1).max(120),
    fullAddress: z.string().trim().max(1000).nullable().optional(),
    consentedToVerify: z.literal(true),
    acceptedPrivacyNotice: z.literal(true),
  })
  .superRefine((value, ctx) => {
    if (value.professionalTitle === "Doctor" && value.specialists.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["specialists"],
        message: "Select at least one specialist for doctors.",
      });
    }
  });

/**
 * Edits a verified NMD's own profile. Email is the sign-in identity and is
 * deliberately not part of this payload, so it can never be changed here.
 */
export const updateHcpProfileRequestSchema = z
  .object({
    fullName: z.string().trim().min(1).max(255),
    professionalTitle: nmdProfessionalTitleSchema,
    specialists: z.array(nmdSpecialistSchema).max(3).default([]),
    licenseNumber: z.string().trim().min(1).max(120),
    phone: z.string().trim().max(64).nullable().optional(),
    institution: z.string().trim().min(1).max(255),
    country: z.string().trim().min(1).max(120),
    fullAddress: z.string().trim().max(1000).nullable().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.professionalTitle === "Doctor" && value.specialists.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["specialists"],
        message: "Select at least one specialist for doctors.",
      });
    }
  });

export const nmdProfileApi = makeApi([
  {
    method: "get",
    path: "/api/v1/nmd/profile",
    alias: "getHcpProfile",
    response: dataResponseSchema(nmdProfileDtoSchema),
  },
  {
    method: "put",
    path: "/api/v1/nmd/profile",
    alias: "submitHcpProfile",
    parameters: [
      { name: "body", type: "Body", schema: submitHcpProfileRequestSchema },
    ],
    response: dataResponseSchema(nmdProfileDtoSchema),
  },
  {
    method: "patch",
    path: "/api/v1/nmd/profile",
    alias: "updateHcpProfile",
    parameters: [
      { name: "body", type: "Body", schema: updateHcpProfileRequestSchema },
    ],
    response: dataResponseSchema(nmdProfileDtoSchema),
  },
]);

export type HcpProfessionalTitle = z.infer<typeof nmdProfessionalTitleSchema>;
export type HcpVerificationStatus = z.infer<
  typeof nmdVerificationStatusSchema
>;
export type HcpProfileDto = z.infer<typeof nmdProfileDtoSchema>;
export type SubmitHcpProfileRequest = z.infer<
  typeof submitHcpProfileRequestSchema
>;
export type UpdateHcpProfileRequest = z.infer<
  typeof updateHcpProfileRequestSchema
>;
