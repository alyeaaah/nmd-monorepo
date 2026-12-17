import { runInTransaction } from "../../../config/transaction";
import type {
  DecideHcpRequest,
  HcpProfessionalTitle,
  HcpRequestDto,
  HcpRequestListQuery,
  HcpRequestSummary,
} from "@repo/shared-schema";
import { prisma } from "../../../config/prisma";
import type { Prisma } from "../../../generated/prisma/client";

const requestInclude = { user: true } satisfies Prisma.UserProfileInclude;
type RequestProfile = Prisma.UserProfileGetPayload<{
  include: typeof requestInclude;
}>;

export class HcpRequestServiceError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
  }
}

function requireProfileValue(value: string | null, field: string) {
  if (!value) {
    throw new HcpRequestServiceError(500, `NMD profile is missing ${field}`);
  }
  return value;
}

export function toHcpRequestDto(profile: RequestProfile): HcpRequestDto {
  const status =
    profile.verificationStatus === "verified" ||
    profile.verificationStatus === "rejected"
      ? profile.verificationStatus
      : "pending";

  const submittedAt =
    profile.submittedAt ?? profile.nmdCreatedAt ?? profile.createdAt;

  return {
    id: profile.id,
    userId: profile.userId,
    fullName: profile.user.name,
    email: profile.user.email,
    professionalTitle: requireProfileValue(
      profile.professionalTitle,
      "professionalTitle",
    ) as HcpProfessionalTitle,
    specialists: profile.specialists,
    licenseNumber: requireProfileValue(profile.licenseNumber, "licenseNumber"),
    phone: profile.phone,
    institution: requireProfileValue(profile.institution, "institution"),
    country: requireProfileValue(profile.country, "country"),
    fullAddress: profile.fullAddress,
    status,
    submittedAt: submittedAt.toISOString(),
    verifiedAt: profile.verifiedAt?.toISOString() ?? null,
    rejectedAt: profile.rejectedAt?.toISOString() ?? null,
    rejectionReason: profile.rejectionReason,
    accountCreatedAt: profile.user.createdAt.toISOString(),
  };
}

export const nmdRequestsService = {
  async countPending() {
    return prisma.userProfile.count({
      where: {
        hasHcpProfile: true,
        OR: [{ verificationStatus: "pending" }, { verificationStatus: null }],
      },
    });
  },

  async findPage(query: HcpRequestListQuery) {
    const filters: Prisma.UserProfileWhereInput[] = [];
    if (query.status === "pending") {
      filters.push({
        OR: [{ verificationStatus: "pending" }, { verificationStatus: null }],
      });
    } else if (query.status) {
      filters.push({ verificationStatus: query.status });
    }
    if (query.createdFrom) {
      filters.push({ submittedAt: { gte: new Date(query.createdFrom) } });
    }
    if (query.q) {
      filters.push({
        OR: [
          { user: { name: { contains: query.q, mode: "insensitive" } } },
          { user: { email: { contains: query.q, mode: "insensitive" } } },
          { institution: { contains: query.q, mode: "insensitive" } },
          { licenseNumber: { contains: query.q, mode: "insensitive" } },
        ],
      });
    }

    const where: Prisma.UserProfileWhereInput = {
      hasHcpProfile: true,
      ...(filters.length ? { AND: filters } : {}),
    };

    const [profiles, total, pending, verified, rejected] =
      await prisma.$transaction([
        prisma.userProfile.findMany({
          where,
          include: requestInclude,
          orderBy: [{ submittedAt: "desc" }, { id: "asc" }],
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
        }),
        prisma.userProfile.count({ where }),
        prisma.userProfile.count({
          where: {
            hasHcpProfile: true,
            OR: [
              { verificationStatus: "pending" },
              { verificationStatus: null },
            ],
          },
        }),
        prisma.userProfile.count({
          where: { hasHcpProfile: true, verificationStatus: "verified" },
        }),
        prisma.userProfile.count({
          where: { hasHcpProfile: true, verificationStatus: "rejected" },
        }),
      ]);

    const summary: HcpRequestSummary = { pending, verified, rejected };

    return {
      requests: profiles.map(toHcpRequestDto),
      total,
      summary,
    };
  },

  async findById(id: string) {
    return prisma.userProfile.findFirst({
      where: { id, hasHcpProfile: true },
      include: requestInclude,
    });
  },

  async decide(id: string, input: DecideHcpRequest) {
    return runInTransaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "user_profiles" WHERE "id" = ${id}::uuid FOR UPDATE`;
      const current = await tx.userProfile.findFirst({
        where: { id, hasHcpProfile: true },
      });
      if (!current)
        throw new HcpRequestServiceError(404, "NMD request not found");
      if (
        current.verificationStatus &&
        current.verificationStatus !== "pending"
      ) {
        throw new HcpRequestServiceError(
          409,
          "This NMD request has already been reviewed",
        );
      }

      const now = new Date();
      return tx.userProfile.update({
        where: { id },
        data:
          input.status === "verified"
            ? {
                verificationStatus: "verified",
                verifiedAt: now,
                rejectedAt: null,
                rejectionReason: null,
                nmdUpdatedAt: now,
              }
            : {
                verificationStatus: "rejected",
                verifiedAt: null,
                rejectedAt: now,
                rejectionReason: input.reason,
                nmdUpdatedAt: now,
              },
        include: requestInclude,
      });
    });
  },
};
