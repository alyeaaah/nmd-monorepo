import type {
  HcpProfileDto,
  SubmitHcpProfileRequest,
} from "@repo/shared-schema";
import { prisma } from "../../../config/prisma";

type UserWithHcpProfile = Awaited<
  ReturnType<typeof prisma.user.findUnique>
> & {
  hcpProfile?: {
    id: string;
    userId: string;
    professionalTitle: string;
    specialists: string[];
    licenseNumber: string;
    phone: string | null;
    institution: string;
    country: string;
    fullAddress: string | null;
    verificationStatus: string;
    submittedAt: Date;
    verifiedAt: Date | null;
    rejectedAt: Date | null;
    rejectionReason: string | null;
    createdAt: Date;
    updatedAt: Date;
  } | null;
};

function status(value: string | null | undefined): HcpProfileDto["verificationStatus"] {
  if (value === "pending" || value === "verified" || value === "rejected") {
    return value;
  }
  return "not_submitted";
}

export function toHcpProfileDto(user: UserWithHcpProfile): HcpProfileDto {
  const profile = user?.hcpProfile;

  return {
    id: profile?.id ?? null,
    userId: user?.id ?? "",
    fullName: user?.name ?? "",
    email: user?.email ?? "",
    professionalTitle:
      (profile?.professionalTitle as HcpProfileDto["professionalTitle"]) ?? null,
    specialists: profile?.specialists ?? [],
    licenseNumber: profile?.licenseNumber ?? null,
    phone: profile?.phone ?? null,
    institution: profile?.institution ?? null,
    country: profile?.country ?? null,
    fullAddress: profile?.fullAddress ?? null,
    verificationStatus: status(profile?.verificationStatus),
    submittedAt: profile?.submittedAt.toISOString() ?? null,
    verifiedAt: profile?.verifiedAt?.toISOString() ?? null,
    rejectedAt: profile?.rejectedAt?.toISOString() ?? null,
    rejectionReason: profile?.rejectionReason ?? null,
    createdAt: profile?.createdAt.toISOString() ?? null,
    updatedAt: profile?.updatedAt.toISOString() ?? null,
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
      include: { hcpProfile: true },
    });
    if (!user) throw new HcpProfileServiceError(404, "User not found");

    return toHcpProfileDto(user);
  },

  async submit(userId: string, input: SubmitHcpProfileRequest) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { hcpProfile: true },
    });
    if (!user) throw new HcpProfileServiceError(404, "User not found");
    if (user.hcpProfile?.verificationStatus === "verified") {
      throw new HcpProfileServiceError(
        409,
        "Verified professional profiles cannot be resubmitted.",
      );
    }

    const profile = await prisma.hcpProfile.upsert({
      where: { userId },
      create: {
        userId,
        professionalTitle: input.professionalTitle,
        specialists:
          input.professionalTitle === "Doctor" ? input.specialists : [],
        licenseNumber: input.licenseNumber,
        phone: input.phone ?? null,
        institution: input.institution,
        country: input.country,
        fullAddress: input.fullAddress ?? null,
        verificationStatus: "pending",
        consentedToVerify: input.consentedToVerify,
        acceptedPrivacyNotice: input.acceptedPrivacyNotice,
      },
      update: {
        professionalTitle: input.professionalTitle,
        specialists:
          input.professionalTitle === "Doctor" ? input.specialists : [],
        licenseNumber: input.licenseNumber,
        phone: input.phone ?? null,
        institution: input.institution,
        country: input.country,
        fullAddress: input.fullAddress ?? null,
        verificationStatus: "pending",
        submittedAt: new Date(),
        rejectedAt: null,
        rejectionReason: null,
        consentedToVerify: input.consentedToVerify,
        acceptedPrivacyNotice: input.acceptedPrivacyNotice,
        updatedAt: new Date(),
      },
    });

    return toHcpProfileDto({ ...user, hcpProfile: profile });
  },
};
