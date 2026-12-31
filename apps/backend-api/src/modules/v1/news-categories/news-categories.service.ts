import { runInTransaction } from "../../../config/transaction";
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../config/prisma";
import { countNewsCategoryReferences } from "./news-category-references";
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
    public readonly retirementConflict?: { code: "CATEGORY_IN_USE"; categoryId: string; referenceCount: number },
  ) {
    super(message);
  }
}

/** QA #44: names are unique (case-insensitive) among live categories. */
async function assertNameAvailable(name: string, excludeId?: bigint, db: Pick<Prisma.TransactionClient, "newsCategory"> = prisma) {
  const existing = await db.newsCategory.findFirst({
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

/** Match the migration's NFKD + ASCII-only case conversion and fallback. */
export function newsCategorySlugBase(name: string): string {
  return name.normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[A-Z]/g, letter => letter.toLowerCase())
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60).replace(/-+$/g, "") || "section";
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
    slug: category.slug,
    name: category.name,
    description: category.description ?? null,
    status: category.status,
    createdAt: category.createdAt.toISOString(),
    updatedAt: category.updatedAt.toISOString(),
    deletedAt: category.deletedAt?.toISOString() ?? null,
  };
}

export function toNewsCategoryOptionDto(
  category: Pick<NewsCategoryModel, "id" | "slug" | "name" | "status">,
): NewsCategoryOptionDto {
  return {
    id: newsCategoryId(category.id) ?? "",
    slug: category.slug,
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

async function assertCategoryCanRetire(tx: Prisma.TransactionClient, id: bigint) {
  const referenceCount = await countNewsCategoryReferences(tx, id);
  if (referenceCount > 0) {
    throw new NewsCategoryServiceError(409,
      `Section is still referenced by ${referenceCount} ${referenceCount === 1 ? "story" : "stories"}. Reassign the working and live articles before retiring it.`,
      { code: "CATEGORY_IN_USE", categoryId: id.toString(), referenceCount });
  }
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

  findPublicBySlug(slug: string): Promise<NewsCategoryModel | null> {
    return prisma.newsCategory.findFirst({ where: { slug, status: true, deletedAt: null } });
  },

  async create(input: NewsCategoryInput): Promise<NewsCategoryModel> {
    const base = newsCategorySlugBase(input.name);
    // The unique index includes deleted rows. The database, not a preflight
    // read, resolves collisions between concurrent creates.
    for (let suffix = 1; suffix <= 1000; suffix++) {
      await assertNameAvailable(input.name);
      const slug = suffix === 1 ? base : `${base}-${suffix}`;
      try {
        return await prisma.newsCategory.create({
          data: { name: input.name, slug, description: input.description ?? null, status: input.status ?? true },
        });
      } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
      }
    }
    throw new NewsCategoryServiceError(409, "No available section slug; choose a different category name");
  },

  async update(
    category: NewsCategoryModel,
    input: UpdateNewsCategoryInput,
  ): Promise<NewsCategoryModel> {
    return runInTransaction(async tx => {
      // ReadCommitted deliberately takes a fresh reference snapshot AFTER
      // acquiring the category lock, including a save that just committed.
      const locked = await lockNewsCategoryForUpdate(tx, category.id.toString());
      if (!locked) throw new NewsCategoryServiceError(404, "News category not found");
      if (input.status === false) await assertCategoryCanRetire(tx, locked.id);
      if (input.name !== undefined) await assertNameAvailable(input.name, locked.id, tx);
      return tx.newsCategory.update({
        where: { id: locked.id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.status !== undefined ? { status: input.status } : {}),
        },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
  },

  async softDelete(category: NewsCategoryModel): Promise<NewsCategoryModel> {
    return runInTransaction(async tx => {
      const locked = await lockNewsCategoryForUpdate(tx, category.id.toString());
      if (!locked) throw new NewsCategoryServiceError(404, "News category not found");
      await assertCategoryCanRetire(tx, locked.id);
      return tx.newsCategory.update({
        where: { id: locked.id },
        data: { deletedAt: new Date() },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
  },
};
