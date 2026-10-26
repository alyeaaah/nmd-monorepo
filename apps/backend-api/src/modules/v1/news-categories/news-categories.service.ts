import { runInTransaction } from "../../../config/transaction";
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../config/prisma";
import type {
  NewsCategoryDto,
  NewsCategoryListQuery,
  NewsCategoryOptionDto,
} from "@repo/shared-schema";

export interface NewsCategoryInput {
  name: string;
  description?: string | null;
  status?: boolean;
}

export type UpdateNewsCategoryInput = Partial<NewsCategoryInput>;
export type NewsCategoryModel = Prisma.NewsCategoryGetPayload<object>;

const DEFAULT_CATEGORY_LIST_QUERY: NewsCategoryListQuery = {
  page: 1,
  pageSize: 20,
  sortBy: "createdAt",
  sortOrder: "desc",
};

export class NewsCategoryServiceError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** QA #44: names are unique (case-insensitive) among live categories. */
async function assertNameAvailable(name: string, excludeId?: bigint) {
  const existing = await prisma.newsCategory.findFirst({
    where: {
      deletedAt: null,
      name: { equals: name.trim(), mode: Prisma.QueryMode.insensitive },
      ...(excludeId !== undefined ? { id: { not: excludeId } } : {}),
    },
    select: { id: true },
  });
  if (existing) {
    throw new NewsCategoryServiceError(409, "A category with this name already exists");
  }
}

export function parseNewsCategoryId(id: string) {
  try {
    return BigInt(id);
  } catch {
    throw new NewsCategoryServiceError(400, "Invalid id");
  }
}

export function newsCategoryId(id: bigint | number | string | null | undefined) {
  return id == null ? null : id.toString();
}

export function toNewsCategoryDto(
  category: NewsCategoryModel,
): NewsCategoryDto {
  return {
    id: newsCategoryId(category.id) ?? "",
    name: category.name,
    description: category.description ?? null,
    status: category.status,
    createdAt: category.createdAt.toISOString(),
    updatedAt: category.updatedAt.toISOString(),
    deletedAt: category.deletedAt?.toISOString() ?? null,
  };
}

export function toNewsCategoryOptionDto(
  category: Pick<NewsCategoryModel, "id" | "name" | "status">,
): NewsCategoryOptionDto {
  return {
    id: newsCategoryId(category.id) ?? "",
    name: category.name,
    status: category.status,
  };
}

function categoryWhere(query: NewsCategoryListQuery) {
  return {
    deletedAt: null,
    ...(query.q
      ? { name: { contains: query.q, mode: Prisma.QueryMode.insensitive } }
      : {}),
    ...(query.status !== undefined ? { status: query.status } : {}),
  } satisfies Prisma.NewsCategoryWhereInput;
}

function categoryOrderBy(query: NewsCategoryListQuery) {
  const direction = query.sortOrder ?? "desc";
  if (query.sortBy === "name") {
    return [
      { name: direction },
      { id: "asc" },
    ] satisfies Prisma.NewsCategoryOrderByWithRelationInput[];
  }
  if (query.sortBy === "updatedAt") {
    return [
      { updatedAt: direction },
      { id: direction },
    ] satisfies Prisma.NewsCategoryOrderByWithRelationInput[];
  }
  return [
    { createdAt: direction },
    { id: direction },
  ] satisfies Prisma.NewsCategoryOrderByWithRelationInput[];
}

export async function lockNewsCategoryForUpdate(
  tx: Prisma.TransactionClient,
  categoryId: string,
): Promise<NewsCategoryModel | null> {
  const id = parseNewsCategoryId(categoryId);
  await tx.$queryRaw`
    SELECT "id"
    FROM "news_categories"
    WHERE "id" = ${id}
      AND "deleted_at" IS NULL
    FOR UPDATE
  `;
  return tx.newsCategory.findFirst({ where: { id, deletedAt: null } });
}

export const newsCategoriesService = {
  async findPage(
    query: NewsCategoryListQuery = DEFAULT_CATEGORY_LIST_QUERY,
  ): Promise<{ categories: NewsCategoryModel[]; total: number }> {
    const normalizedQuery = { ...DEFAULT_CATEGORY_LIST_QUERY, ...query };
    const where = categoryWhere(normalizedQuery);
    const [categories, total] = await Promise.all([
      prisma.newsCategory.findMany({
        where,
        orderBy: categoryOrderBy(normalizedQuery),
        skip: (normalizedQuery.page - 1) * normalizedQuery.pageSize,
        take: normalizedQuery.pageSize,
      }),
      prisma.newsCategory.count({ where }),
    ]);
    return { categories, total };
  },

  async findPublicPage(
    query: NewsCategoryListQuery = DEFAULT_CATEGORY_LIST_QUERY,
  ): Promise<{ categories: NewsCategoryModel[]; total: number }> {
    const normalizedQuery = {
      ...DEFAULT_CATEGORY_LIST_QUERY,
      ...query,
      status: true,
    };
    const where = categoryWhere(normalizedQuery);
    const [categories, total] = await Promise.all([
      prisma.newsCategory.findMany({
        where,
        orderBy: categoryOrderBy(normalizedQuery),
        skip: (normalizedQuery.page - 1) * normalizedQuery.pageSize,
        take: normalizedQuery.pageSize,
      }),
      prisma.newsCategory.count({ where }),
    ]);
    return { categories, total };
  },

  async listOptions(
    query: NewsCategoryListQuery = DEFAULT_CATEGORY_LIST_QUERY,
  ) {
    const normalizedQuery = {
      ...DEFAULT_CATEGORY_LIST_QUERY,
      ...query,
      status: query.status ?? true,
    };
    return prisma.newsCategory.findMany({
      where: categoryWhere(normalizedQuery),
      orderBy: [{ name: "asc" }, { id: "asc" }],
      take: normalizedQuery.pageSize,
    });
  },

  findById(id: string): Promise<NewsCategoryModel | null> {
    return prisma.newsCategory.findFirst({
      where: { id: parseNewsCategoryId(id), deletedAt: null },
    });
  },

  async create(input: NewsCategoryInput): Promise<NewsCategoryModel> {
    await assertNameAvailable(input.name);
    return prisma.newsCategory.create({
      data: {
        name: input.name,
        description: input.description ?? null,
        status: input.status ?? true,
      },
    });
  },

  async update(
    category: NewsCategoryModel,
    input: UpdateNewsCategoryInput,
  ): Promise<NewsCategoryModel> {
    if (input.name !== undefined) await assertNameAvailable(input.name, category.id);
    return prisma.newsCategory.update({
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

  async softDelete(category: NewsCategoryModel): Promise<NewsCategoryModel> {
    return runInTransaction(
      async (tx) => {
        const lockedCategory = await lockNewsCategoryForUpdate(
          tx,
          newsCategoryId(category.id) ?? "",
        );
        if (!lockedCategory) {
          throw new NewsCategoryServiceError(
            404,
            "News category not found",
          );
        }

        // Add check for active news items if needed once news entity is added
        return tx.newsCategory.update({
          where: { id: category.id },
          data: { deletedAt: new Date() },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  },
};
