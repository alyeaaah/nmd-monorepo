import { makeApi } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema, isoDateStringSchema } from "../common";

export const hcpProfessionalTitleSchema = z.enum([
  "Doctor",
  "Nurses and Midwives",
  "Pharmacists",
  "Dentists",
  "Clinical Psychologists and Psychiatrists",
]);

export const hcpSpecialistSchema = z
  .string()
  .trim()
  .min(1)
  .max(80);

export const hcpVerificationStatusSchema = z.enum([
  "not_submitted",
  "pending",
  "verified",
  "rejected",
]);

export const hcpProfileDtoSchema = z.object({
  id: z.string().uuid().nullable(),
  userId: z.string().uuid(),
  fullName: z.string(),
  email: z.string().email(),
  professionalTitle: hcpProfessionalTitleSchema.nullable(),
  specialists: z.array(hcpSpecialistSchema).default([]),
  licenseNumber: z.string().nullable(),
  phone: z.string().nullable(),
  institution: z.string().nullable(),
  country: z.string().nullable(),
  fullAddress: z.string().nullable(),
  verificationStatus: hcpVerificationStatusSchema,
  submittedAt: isoDateStringSchema.nullable(),
  verifiedAt: isoDateStringSchema.nullable(),
  rejectedAt: isoDateStringSchema.nullable(),
  rejectionReason: z.string().nullable(),
  createdAt: isoDateStringSchema.nullable(),
  updatedAt: isoDateStringSchema.nullable(),
});

export const submitHcpProfileRequestSchema = z
  .object({
    professionalTitle: hcpProfessionalTitleSchema,
    specialists: z.array(hcpSpecialistSchema).max(3).default([]),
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
 * Edits a verified HCP's own profile. Email is the sign-in identity and is
 * deliberately not part of this payload, so it can never be changed here.
 */
export const updateHcpProfileRequestSchema = z
  .object({
    fullName: z.string().trim().min(1).max(255),
    professionalTitle: hcpProfessionalTitleSchema,
    specialists: z.array(hcpSpecialistSchema).max(3).default([]),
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

export const hcpProfileApi = makeApi([
  {
    method: "get",
    path: "/api/v1/hcp/profile",
    alias: "getHcpProfile",
    response: dataResponseSchema(hcpProfileDtoSchema),
  },
  {
    method: "put",
    path: "/api/v1/hcp/profile",
    alias: "submitHcpProfile",
    parameters: [
      { name: "body", type: "Body", schema: submitHcpProfileRequestSchema },
    ],
    response: dataResponseSchema(hcpProfileDtoSchema),
  },
  {
    method: "patch",
    path: "/api/v1/hcp/profile",
    alias: "updateHcpProfile",
    parameters: [
      { name: "body", type: "Body", schema: updateHcpProfileRequestSchema },
    ],
    response: dataResponseSchema(hcpProfileDtoSchema),
  },
]);

export type HcpProfessionalTitle = z.infer<typeof hcpProfessionalTitleSchema>;
export type HcpVerificationStatus = z.infer<
  typeof hcpVerificationStatusSchema
>;
export type HcpProfileDto = z.infer<typeof hcpProfileDtoSchema>;
export type SubmitHcpProfileRequest = z.infer<
  typeof submitHcpProfileRequestSchema
>;
export type UpdateHcpProfileRequest = z.infer<
  typeof updateHcpProfileRequestSchema
>;
