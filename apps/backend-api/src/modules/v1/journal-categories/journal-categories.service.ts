import { runInTransaction } from "../../../config/transaction";
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../config/prisma";
import type {
  JournalCategoryDto,
  JournalCategoryListQuery,
  JournalCategoryOptionDto,
} from "@repo/shared-schema";

export type JournalCategoryModel = Prisma.JournalCategoryGetPayload<object>;

export class JournalCategoryServiceError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** QA #44: names are unique (case-insensitive) among live categories. */
async function assertNameAvailable(name: string, excludeId?: bigint) {
  const existing = await prisma.journalCategory.findFirst({
    where: {
      deletedAt: null,
      name: { equals: name.trim(), mode: Prisma.QueryMode.insensitive },
      ...(excludeId !== undefined ? { id: { not: excludeId } } : {}),
    },
    select: { id: true },
  });
  if (existing) {
    throw new JournalCategoryServiceError(409, "A category with this name already exists");
  }
}

export function parseJournalCategoryId(id: string) {
  try {
    return BigInt(id);
  } catch {
    throw new JournalCategoryServiceError(400, "Invalid id");
  }
}

export function journalCategoryId(
  id: bigint | number | string | null | undefined,
) {
  return id == null ? null : id.toString();
}

export function toJournalCategoryDto(
  category: JournalCategoryModel,
): JournalCategoryDto {
  return {
    id: journalCategoryId(category.id) ?? "",
    name: category.name,
    description: category.description ?? null,
    status: category.status,
    createdAt: category.createdAt.toISOString(),
    updatedAt: category.updatedAt.toISOString(),
    deletedAt: category.deletedAt?.toISOString() ?? null,
  };
}

export function toJournalCategoryOptionDto(
  category: JournalCategoryModel,
): JournalCategoryOptionDto {
  return {
    id: journalCategoryId(category.id) ?? "",
    name: category.name,
    status: category.status,
  };
}

function categoryWhere(query: JournalCategoryListQuery) {
  return {
    deletedAt: null,
    ...(query.q
      ? { name: { contains: query.q, mode: Prisma.QueryMode.insensitive } }
      : {}),
    ...(query.status !== undefined ? { status: query.status } : {}),
  } satisfies Prisma.JournalCategoryWhereInput;
}

export async function lockJournalCategoryForUpdate(
  tx: Prisma.TransactionClient,
  categoryId: string,
): Promise<JournalCategoryModel | null> {
  const id = parseJournalCategoryId(categoryId);
  await tx.$queryRaw`
    SELECT "id"
    FROM "journal_categories"
    WHERE "id" = ${id}
      AND "deleted_at" IS NULL
    FOR UPDATE
  `;
  return tx.journalCategory.findFirst({ where: { id, deletedAt: null } });
}

const DEFAULT_CATEGORY_LIST_QUERY: JournalCategoryListQuery = {
  page: 1,
  pageSize: 20,
};

export const journalCategoriesService = {
  async findPage(
    query: JournalCategoryListQuery = DEFAULT_CATEGORY_LIST_QUERY,
  ): Promise<{ categories: JournalCategoryModel[]; total: number }> {
    const normalizedQuery = { ...DEFAULT_CATEGORY_LIST_QUERY, ...query };
    const where = categoryWhere(normalizedQuery);
    const [categories, total] = await Promise.all([
      prisma.journalCategory.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (normalizedQuery.page - 1) * normalizedQuery.pageSize,
        take: normalizedQuery.pageSize,
      }),
      prisma.journalCategory.count({ where }),
    ]);
    return { categories, total };
  },

  async listOptions(
    query: JournalCategoryListQuery = DEFAULT_CATEGORY_LIST_QUERY,
  ) {
    const normalizedQuery = {
      ...DEFAULT_CATEGORY_LIST_QUERY,
      ...query,
      status: query.status ?? true,
    };
    return prisma.journalCategory.findMany({
      where: categoryWhere(normalizedQuery),
      orderBy: [{ name: "asc" }, { id: "asc" }],
      take: normalizedQuery.pageSize,
    });
  },

  findById(id: string): Promise<JournalCategoryModel | null> {
    return prisma.journalCategory.findFirst({
      where: { id: parseJournalCategoryId(id), deletedAt: null },
    });
  },

  async create(input: {
    name: string;
    description?: string | null;
    status?: boolean;
  }): Promise<JournalCategoryModel> {
    await assertNameAvailable(input.name);
    return prisma.journalCategory.create({
      data: {
        name: input.name,
        description: input.description ?? null,
        status: input.status ?? true,
      },
    });
  },

  async update(
    category: JournalCategoryModel,
    input: {
      name?: string;
      description?: string | null;
      status?: boolean;
    },
  ): Promise<JournalCategoryModel> {
    if (input.name !== undefined) await assertNameAvailable(input.name, category.id);
    return prisma.journalCategory.update({
      where: { id: category.id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      },
    });
  },

  async softDelete(
    category: JournalCategoryModel,
  ): Promise<JournalCategoryModel> {
    return runInTransaction(
      async (tx) => {
        const lockedCategory = await lockJournalCategoryForUpdate(
          tx,
          journalCategoryId(category.id) ?? "",
        );
        if (!lockedCategory) {
          throw new JournalCategoryServiceError(
            404,
            "Journal category not found",
          );
        }

        return tx.journalCategory.update({
          where: { id: category.id },
          data: { deletedAt: new Date() },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  },
};

