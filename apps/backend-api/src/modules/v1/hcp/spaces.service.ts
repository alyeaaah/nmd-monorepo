import type {
  HcpSpaceJoinStatus,
  HcpSpaceListItemDto,
  HcpSpaceListQuery,
  SpaceAccessType,
} from "@repo/shared-schema";
import { prisma } from "../../../config/prisma";
import { Prisma } from "../../../generated/prisma/client";

const hcpSpaceInclude = (userId: string) =>
  ({
    memberships: {
      where: { userId },
      select: { status: true, rejectionReason: true },
    },
    _count: {
      select: { memberships: { where: { status: "ACTIVE" } } },
    },
  }) satisfies Prisma.SpaceInclude;

type HcpSpaceModel = Prisma.SpaceGetPayload<{
  include: ReturnType<typeof hcpSpaceInclude>;
}>;

export class HcpSpaceServiceError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
  }
}

function accessTypeFromDb(value: string): SpaceAccessType {
  if (value === "REQUEST_TO_JOIN") return "request-to-join";
  if (value === "INVITATION_ONLY") return "invitation-only";
  return "open";
}

function joinStatusFromDb(value?: string): HcpSpaceJoinStatus {
  if (value === "INVITED") return "invited";
  if (value === "PENDING") return "pending";
  if (value === "ACTIVE") return "active";
  if (value === "REJECTED") return "rejected";
  return "not-joined";
}

function accessTypeToDb(value: SpaceAccessType) {
  if (value === "request-to-join") return "REQUEST_TO_JOIN" as const;
  if (value === "invitation-only") return "INVITATION_ONLY" as const;
  return "OPEN" as const;
}

export function toHcpSpaceDto(space: HcpSpaceModel): HcpSpaceListItemDto {
  const membership = space.memberships[0];
  return {
    id: space.id,
    name: space.name,
    slug: space.slug,
    description: space.description,
    thumbnailUrl: space.thumbnailUrl,
    accessType: accessTypeFromDb(space.accessType),
    activeMemberCount: space._count.memberships,
    joinStatus: joinStatusFromDb(membership?.status),
    rejectionReason: membership?.rejectionReason ?? null,
  };
}

function joinStatusWhere(
  userId: string,
  status: HcpSpaceJoinStatus,
): Prisma.SpaceWhereInput {
  if (status === "not-joined") {
    return {
      OR: [
        { memberships: { none: { userId } } },
        { memberships: { some: { userId, status: "REMOVED" } } },
      ],
    };
  }
  return {
    memberships: {
      some: { userId, status: status.toUpperCase() as "ACTIVE" },
    },
  };
}

export const hcpSpacesService = {
  async get(userId: string, spaceId: string) {
    const space = await prisma.space.findFirst({
      where: {
        id: spaceId,
        status: "ACTIVE",
        deletedAt: null,
        OR: [
          { accessType: { not: "INVITATION_ONLY" } },
          {
            memberships: {
              some: { userId, status: { in: ["INVITED", "ACTIVE"] } },
            },
          },
        ],
      },
      include: hcpSpaceInclude(userId),
    });
    if (!space) throw new HcpSpaceServiceError(404, "Space not found");
    const active = space.memberships[0]?.status === "ACTIVE";
    return {
      ...toHcpSpaceDto(space),
      canReadPosts: space.accessType === "OPEN" || active,
      canInteract: active,
    };
  },

  async list(userId: string, query: HcpSpaceListQuery) {
    const where: Prisma.SpaceWhereInput = {
      status: "ACTIVE",
      deletedAt: null,
      AND: [
        {
          OR: [
            { accessType: { not: "INVITATION_ONLY" } },
            {
              memberships: {
                some: { userId, status: { in: ["INVITED", "ACTIVE"] } },
              },
            },
          ],
        },
        ...(query.joinStatus
          ? [joinStatusWhere(userId, query.joinStatus)]
          : []),
      ],
      ...(query.accessType
        ? { accessType: accessTypeToDb(query.accessType) }
        : {}),
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: "insensitive" } },
              { description: { contains: query.q, mode: "insensitive" } },
            ],
          }
        : {}),
    };
    const include = hcpSpaceInclude(userId);
    const [spaces, total] = await prisma.$transaction([
      prisma.space.findMany({
        where,
        include,
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      prisma.space.count({ where }),
    ]);
    return { spaces: spaces.map(toHcpSpaceDto), total };
  },

  async join(userId: string, spaceId: string) {
    const space = await prisma.space.findFirst({
      where: { id: spaceId, status: "ACTIVE", deletedAt: null },
      include: { memberships: { where: { userId } } },
    });
    if (!space) throw new HcpSpaceServiceError(404, "Space not found");

    const membership = space.memberships[0];
    if (membership?.status === "ACTIVE") {
      throw new HcpSpaceServiceError(409, "You already joined this space");
    }
    if (membership?.status === "PENDING") {
      throw new HcpSpaceServiceError(409, "Your join request is still pending");
    }
    if (membership?.status === "REJECTED") {
      throw new HcpSpaceServiceError(409, "Your join request was rejected");
    }
    if (
      space.accessType === "INVITATION_ONLY" &&
      membership?.status !== "INVITED"
    ) {
      throw new HcpSpaceServiceError(403, "This space is invitation only");
    }

    const active =
      space.accessType === "OPEN" || membership?.status === "INVITED";
    const now = new Date();
    return prisma.spaceMembership.upsert({
      where: { spaceId_userId: { spaceId, userId } },
      create: {
        spaceId,
        userId,
        source: active
          ? membership?.status === "INVITED"
            ? "INVITATION"
            : "OPEN_JOIN"
          : "JOIN_REQUEST",
        status: active ? "ACTIVE" : "PENDING",
        requestedAt: active ? null : now,
        joinedAt: active ? now : null,
      },
      update: {
        source: active ? (membership?.source ?? "OPEN_JOIN") : "JOIN_REQUEST",
        status: active ? "ACTIVE" : "PENDING",
        requestedAt: active ? membership?.requestedAt : now,
        joinedAt: active ? now : null,
        rejectionReason: null,
        removedAt: null,
        removedById: null,
        removalReason: null,
        updatedAt: now,
      },
    });
  },
};
