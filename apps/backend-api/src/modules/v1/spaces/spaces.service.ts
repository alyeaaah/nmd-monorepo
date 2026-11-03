import type {
  DecideSpaceMember,
  InviteSpaceMembers,
  RemoveSpaceMember,
  SpaceAccessType,
  SpaceCandidateQuery,
  SpaceDto,
  SpaceInput,
  SpaceListQuery,
  SpaceMemberDto,
  SpaceMemberListQuery,
  SpaceStatus,
} from "@repo/shared-schema";
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../config/prisma";

const spaceInclude = {
  memberships: {
    where: { status: { in: ["ACTIVE", "PENDING"] } },
    select: { status: true },
  },
} satisfies Prisma.SpaceInclude;

const memberInclude = {
  user: { include: { profile: true } },
} satisfies Prisma.SpaceMembershipInclude;

type SpaceModel = Prisma.SpaceGetPayload<{ include: typeof spaceInclude }>;
type MemberModel = Prisma.SpaceMembershipGetPayload<{
  include: typeof memberInclude;
}>;

export class SpaceServiceError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
  }
}

function accessTypeToDb(value: SpaceAccessType) {
  if (value === "request-to-join") return "REQUEST_TO_JOIN" as const;
  if (value === "invitation-only") return "INVITATION_ONLY" as const;
  return "OPEN" as const;
}

function accessTypeFromDb(value: string): SpaceAccessType {
  if (value === "REQUEST_TO_JOIN") return "request-to-join";
  if (value === "INVITATION_ONLY") return "invitation-only";
  return "open";
}

function statusToDb(value: SpaceStatus) {
  return value === "active" ? ("ACTIVE" as const) : ("INACTIVE" as const);
}

function spaceData(input: SpaceInput) {
  return {
    name: input.name,
    slug: input.slug,
    description: input.description,
    thumbnailUrl: input.thumbnailUrl,
    thumbnailPublicId: input.thumbnailPublicId ?? null,
    accessType: accessTypeToDb(input.accessType),
    status: statusToDb(input.status),
  };
}

export function toSpaceDto(space: SpaceModel): SpaceDto {
  return {
    id: space.id,
    name: space.name,
    slug: space.slug,
    description: space.description,
    thumbnailUrl: space.thumbnailUrl,
    thumbnailPublicId: space.thumbnailPublicId,
    accessType: accessTypeFromDb(space.accessType),
    status: space.status === "ACTIVE" ? "active" : "inactive",
    activeMemberCount: space.memberships.filter(
      (membership) => membership.status === "ACTIVE",
    ).length,
    pendingRequestCount: space.memberships.filter(
      (membership) => membership.status === "PENDING",
    ).length,
    createdAt: space.createdAt.toISOString(),
    updatedAt: space.updatedAt.toISOString(),
  };
}

function membershipSource(value: string): SpaceMemberDto["source"] {
  if (value === "JOIN_REQUEST") return "join-request";
  if (value === "INVITATION") return "invitation";
  return "open-join";
}

export function toSpaceMemberDto(member: MemberModel): SpaceMemberDto {
  const profile = member.user.profile;
  return {
    membershipId: member.id,
    userId: member.userId,
    fullName: member.user.name,
    email: member.user.email,
    professionalTitle: profile?.professionalTitle ?? null,
    specialists: profile?.specialists ?? [],
    licenseNumber: profile?.licenseNumber ?? null,
    institution: profile?.institution ?? null,
    phone: profile?.phone ?? null,
    country: profile?.country ?? null,
    fullAddress: profile?.fullAddress ?? null,
    status: member.status.toLowerCase() as SpaceMemberDto["status"],
    source: membershipSource(member.source),
    accountCreatedAt: member.user.createdAt.toISOString(),
    createdAt: member.createdAt.toISOString(),
    joinedAt: member.joinedAt?.toISOString() ?? null,
  };
}

function handlePrismaError(error: unknown): never {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  ) {
    throw new SpaceServiceError(409, "A space with this slug already exists");
  }
  throw error;
}

async function activeSpace(id: string) {
  const space = await prisma.space.findFirst({
    where: { id, deletedAt: null },
    include: spaceInclude,
  });
  if (!space) throw new SpaceServiceError(404, "Space not found");
  return space;
}

export const spacesService = {
  async list(query: SpaceListQuery) {
    const where: Prisma.SpaceWhereInput = {
      deletedAt: null,
      ...(query.status ? { status: statusToDb(query.status) } : {}),
      ...(query.accessType
        ? { accessType: accessTypeToDb(query.accessType) }
        : {}),
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: "insensitive" } },
              { slug: { contains: query.q, mode: "insensitive" } },
              { description: { contains: query.q, mode: "insensitive" } },
            ],
          }
        : {}),
    };
    const requestedFrom = query.requestedFrom
      ? new Date(query.requestedFrom)
      : null;
    const [spaces, total] = await prisma.$transaction([
      prisma.space.findMany({
        where,
        include: requestedFrom
          ? {
              memberships: {
                where: {
                  OR: [
                    { status: "ACTIVE" },
                    { status: "PENDING", requestedAt: { gte: requestedFrom } },
                  ],
                },
                select: { status: true },
              },
            }
          : spaceInclude,
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      prisma.space.count({ where }),
    ]);
    return { spaces: spaces.map(toSpaceDto), total };
  },

  async get(id: string) {
    return activeSpace(id);
  },

  async create(input: SpaceInput, actorId: string) {
    try {
      return await prisma.space.create({
        data: {
          ...spaceData(input),
          createdById: actorId,
          updatedById: actorId,
        },
        include: spaceInclude,
      });
    } catch (error) {
      return handlePrismaError(error);
    }
  },

  async update(id: string, input: SpaceInput, actorId: string) {
    await activeSpace(id);
    try {
      return await prisma.space.update({
        where: { id },
        data: {
          ...spaceData(input),
          updatedById: actorId,
          updatedAt: new Date(),
        },
        include: spaceInclude,
      });
    } catch (error) {
      return handlePrismaError(error);
    }
  },

  async remove(id: string, actorId: string) {
    await activeSpace(id);
    await prisma.space.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        updatedById: actorId,
        updatedAt: new Date(),
      },
    });
  },

  async listMembers(id: string, query: SpaceMemberListQuery) {
    await activeSpace(id);
    const statuses =
      query.status === "member"
        ? (["ACTIVE", "INVITED"] as const)
        : ([query.status.toUpperCase()] as const);
    const where: Prisma.SpaceMembershipWhereInput = {
      spaceId: id,
      status: {
        in: [
          ...statuses,
        ] as Prisma.Enumspace_membership_status_enumFilter["in"],
      },
      ...(query.q
        ? {
            OR: [
              { user: { name: { contains: query.q, mode: "insensitive" } } },
              { user: { email: { contains: query.q, mode: "insensitive" } } },
              {
                user: {
                  profile: {
                    institution: { contains: query.q, mode: "insensitive" },
                  },
                },
              },
            ],
          }
        : {}),
    };
    const [members, total] = await prisma.$transaction([
      prisma.spaceMembership.findMany({
        where,
        include: memberInclude,
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      prisma.spaceMembership.count({ where }),
    ]);
    return { members: members.map(toSpaceMemberDto), total };
  },

  async getMember(id: string, membershipId: string) {
    await activeSpace(id);
    const member = await prisma.spaceMembership.findFirst({
      where: { id: membershipId, spaceId: id },
      include: memberInclude,
    });
    if (!member) throw new SpaceServiceError(404, "Space member not found");
    return member;
  },

  async candidates(id: string, query: SpaceCandidateQuery) {
    await activeSpace(id);
    const where: Prisma.UserWhereInput = {
      profile: { hasHcpProfile: true, verificationStatus: "verified" },
      spaceMemberships: {
        none: {
          spaceId: id,
          status: { in: ["ACTIVE", "INVITED", "PENDING"] },
        },
      },
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: "insensitive" } },
              { email: { contains: query.q, mode: "insensitive" } },
              {
                profile: {
                  institution: { contains: query.q, mode: "insensitive" },
                },
              },
            ],
          }
        : {}),
    };
    const [users, total] = await prisma.$transaction([
      prisma.user.findMany({
        where,
        include: { profile: true },
        orderBy: [{ name: "asc" }, { id: "asc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      prisma.user.count({ where }),
    ]);
    return {
      candidates: users.map((user) => ({
        userId: user.id,
        fullName: user.name,
        email: user.email,
        professionalTitle: user.profile?.professionalTitle ?? null,
        licenseNumber: user.profile?.licenseNumber ?? null,
        institution: user.profile?.institution ?? null,
        phone: user.profile?.phone ?? null,
      })),
      total,
    };
  },

  async invite(id: string, input: InviteSpaceMembers, actorId: string) {
    const space = await activeSpace(id);
    if (space.accessType !== "INVITATION_ONLY") {
      throw new SpaceServiceError(
        409,
        "Members can only be invited to invitation-only spaces",
      );
    }
    const eligibleCount = await prisma.user.count({
      where: {
        id: { in: input.userIds },
        profile: { hasHcpProfile: true, verificationStatus: "verified" },
      },
    });
    if (eligibleCount !== new Set(input.userIds).size) {
      throw new SpaceServiceError(
        400,
        "Every invited user must be a verified HCP",
      );
    }
    const now = new Date();
    await prisma.$transaction(
      [...new Set(input.userIds)].map((userId) =>
        prisma.spaceMembership.upsert({
          where: { spaceId_userId: { spaceId: id, userId } },
          create: {
            spaceId: id,
            userId,
            source: "INVITATION",
            status: "INVITED",
            invitedAt: now,
            invitedById: actorId,
          },
          update: {
            source: "INVITATION",
            status: "INVITED",
            invitedAt: now,
            invitedById: actorId,
            removedAt: null,
            removedById: null,
            removalReason: null,
            rejectionReason: null,
            updatedAt: now,
          },
        }),
      ),
    );
    return { invited: new Set(input.userIds).size };
  },

  async decide(
    id: string,
    membershipId: string,
    input: DecideSpaceMember,
    actorId: string,
  ) {
    await activeSpace(id);
    const member = await prisma.spaceMembership.findFirst({
      where: { id: membershipId, spaceId: id, status: "PENDING" },
    });
    if (!member)
      throw new SpaceServiceError(404, "Pending join request not found");
    const approved = input.decision === "approve";
    return prisma.spaceMembership.update({
      where: { id: membershipId },
      data: {
        status: approved ? "ACTIVE" : "REJECTED",
        joinedAt: approved ? new Date() : null,
        reviewedAt: new Date(),
        reviewedById: actorId,
        rejectionReason: approved ? null : input.reason,
        updatedAt: new Date(),
      },
      include: memberInclude,
    });
  },

  async removeMember(
    id: string,
    membershipId: string,
    input: RemoveSpaceMember,
    actorId: string,
  ) {
    await activeSpace(id);
    const member = await prisma.spaceMembership.findFirst({
      where: {
        id: membershipId,
        spaceId: id,
        status: { in: ["ACTIVE", "INVITED"] },
      },
    });
    if (!member) throw new SpaceServiceError(404, "Space member not found");
    await prisma.spaceMembership.update({
      where: { id: membershipId },
      data: {
        status: "REMOVED",
        removedAt: new Date(),
        removedById: actorId,
        removalReason: input.reason ?? null,
        updatedAt: new Date(),
      },
    });
  },
};
