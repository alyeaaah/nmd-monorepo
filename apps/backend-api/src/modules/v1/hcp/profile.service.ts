import type {
  HcpProfileDto,
  SubmitHcpProfileRequest,
  UpdateHcpProfileRequest,
} from "@repo/shared-schema";
import { prisma } from "../../../config/prisma";
import type { Prisma } from "../../../generated/prisma/client";

type UserWithProfile = Prisma.UserGetPayload<{
  include: { profile: true };
}>;

function status(value: string | null | undefined): HcpProfileDto["verificationStatus"] {
  if (value === "pending" || value === "verified" || value === "rejected") {
    return value;
  }
  return "not_submitted";
}

export function toHcpProfileDto(user: UserWithProfile): HcpProfileDto {
  const profile = user.profile?.hasHcpProfile ? user.profile : null;

  return {
    id: profile?.id ?? null,
    userId: user.id,
    fullName: user.name,
    email: user.email,
    professionalTitle:
      (profile?.professionalTitle as HcpProfileDto["professionalTitle"]) ?? null,
    specialists: profile?.specialists ?? [],
    licenseNumber: profile?.licenseNumber ?? null,
    phone: profile?.phone ?? null,
    institution: profile?.institution ?? null,
    country: profile?.country ?? null,
    fullAddress: profile?.fullAddress ?? null,
    verificationStatus: status(profile?.verificationStatus),
    submittedAt: profile?.submittedAt?.toISOString() ?? null,
    verifiedAt: profile?.verifiedAt?.toISOString() ?? null,
    rejectedAt: profile?.rejectedAt?.toISOString() ?? null,
    rejectionReason: profile?.rejectionReason ?? null,
    createdAt: profile?.hcpCreatedAt?.toISOString() ?? null,
    updatedAt: profile?.hcpUpdatedAt?.toISOString() ?? null,
  };
}

export class HcpProfileServiceError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export const hcpProfileService = {
  async get(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { profile: true },
    });
    if (!user) throw new HcpProfileServiceError(404, "User not found");

    return toHcpProfileDto(user);
  },

  async submit(userId: string, input: SubmitHcpProfileRequest) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { profile: true },
    });
    if (!user) throw new HcpProfileServiceError(404, "User not found");
    if (user.profile?.hasHcpProfile && user.profile.verificationStatus === "verified") {
      throw new HcpProfileServiceError(
        409,
        "Verified professional profiles cannot be resubmitted.",
      );
    }

    const now = new Date();
    const profile = await prisma.userProfile.upsert({
      where: { userId },
      create: {
        userId,
        hasHcpProfile: true,
        professionalTitle: input.professionalTitle,
        specialists:
          input.professionalTitle === "Doctor" ? input.specialists : [],
        licenseNumber: input.licenseNumber,
        phone: input.phone ?? null,
        institution: input.institution,
        country: input.country,
        fullAddress: input.fullAddress ?? null,
        verificationStatus: "pending",
        submittedAt: now,
        consentedToVerify: input.consentedToVerify,
        acceptedPrivacyNotice: input.acceptedPrivacyNotice,
        hcpCreatedAt: now,
        hcpUpdatedAt: now,
      },
      update: {
        hasHcpProfile: true,
        professionalTitle: input.professionalTitle,
        specialists:
          input.professionalTitle === "Doctor" ? input.specialists : [],
        licenseNumber: input.licenseNumber,
        phone: input.phone ?? null,
        institution: input.institution,
        country: input.country,
        fullAddress: input.fullAddress ?? null,
        verificationStatus: "pending",
        submittedAt: now,
        rejectedAt: null,
        rejectionReason: null,
        consentedToVerify: input.consentedToVerify,
        acceptedPrivacyNotice: input.acceptedPrivacyNotice,
        hcpCreatedAt: user.profile?.hcpCreatedAt ?? now,
        hcpUpdatedAt: now,
      },
    });

    return toHcpProfileDto({ ...user, profile });
  },

  /** Edits a verified profile in place; email and verification are untouched. */
  async update(userId: string, input: UpdateHcpProfileRequest) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { profile: true },
    });
    if (!user) throw new HcpProfileServiceError(404, "User not found");
    if (
      !user.profile?.hasHcpProfile ||
      user.profile.verificationStatus !== "verified"
    ) {
      throw new HcpProfileServiceError(
        409,
        "Only verified professional profiles can be edited.",
      );
    }

    const [updatedUser, profile] = await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: { name: input.fullName },
      }),
      prisma.userProfile.update({
        where: { userId },
        data: {
          professionalTitle: input.professionalTitle,
          specialists:
            input.professionalTitle === "Doctor" ? input.specialists : [],
          licenseNumber: input.licenseNumber,
          phone: input.phone ?? null,
          institution: input.institution,
          country: input.country,
          fullAddress: input.fullAddress ?? null,
          hcpUpdatedAt: new Date(),
        },
      }),
    ]);

    return toHcpProfileDto({ ...updatedUser, profile });
  },
};
