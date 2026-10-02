import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../config/prisma";
import type {
  CreateJournalRequest,
  JournalDto,
  JournalListItemDto,
  JournalListQuery,
  PublishJournalRequest,
  UpdateJournalRequest,
} from "@repo/shared-schema";
import {
  journalCategoryId,
  lockJournalCategoryForUpdate,
  parseJournalCategoryId,
  toJournalCategoryOptionDto,
} from "../journal-categories/journal-categories.service";

const journalInclude = {
  category: true,
} satisfies Prisma.JournalInclude;

export type JournalModel = Prisma.JournalGetPayload<{
  include: typeof journalInclude;
}>;

const DEFAULT_JOURNAL_LIST_QUERY: JournalListQuery = {
  page: 1,
  pageSize: 20,
};

export class JournalServiceError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function journalId(id: bigint | number | string | null | undefined) {
  return id == null ? null : id.toString();
}

function categoryId(id: string | null | undefined) {
  return id ? parseJournalCategoryId(id) : null;
}

function expectedDate(expectedUpdatedAt?: string) {
  if (!expectedUpdatedAt) return null;
  const date = new Date(expectedUpdatedAt);
  if (Number.isNaN(date.getTime())) {
    throw new JournalServiceError(400, "Invalid expectedUpdatedAt");
  }
  return date;
}

/**
 * Encodes free-text rich content (highlight summary and abstract) as a URI
 * component before persisting, so that markup and special characters are
 * stored safely. Decoded back when read via decodeJournalContent.
 */
function encodeContent(value: string): string {
  return encodeURIComponent(value);
}

function decodeContent(value: string | null): string | null {
  if (value == null) return null;
  try {
    return decodeURIComponent(value);
  } catch {
    // Fall back to the raw stored value if it was not encoded.
    return value;
  }
}

function normalizeKeyPoints(
  keyPoints?: CreateJournalRequest["keyPoints"],
): { value: string }[] {
  return (keyPoints ?? []).map((keyPoint) => ({ value: keyPoint.value }));
}

function normalizeAttachments(
  attachments?: CreateJournalRequest["attachments"],
): Prisma.InputJsonValue {
  return (attachments ?? []) as unknown as Prisma.InputJsonValue;
}

async function assertCategoryAssignable(
  tx: Prisma.TransactionClient,
  categoryIdValue: string | null | undefined,
) {
  if (!categoryIdValue) return null;

  const category = await lockJournalCategoryForUpdate(tx, categoryIdValue);
  if (!category || !category.status) {
    throw new JournalServiceError(400, "Journal category not found");
  }

  return category;
}

function journalWhere(query: JournalListQuery) {
  return {
    deletedAt: null,
    ...(query.q
      ? { title: { contains: query.q, mode: Prisma.QueryMode.insensitive } }
      : {}),
    ...(query.categoryId !== undefined
      ? { categoryId: categoryId(query.categoryId) }
      : {}),
    ...(query.publicationStatus !== undefined
      ? { publicationStatus: query.publicationStatus }
      : {}),
  } satisfies Prisma.JournalWhereInput;
}

function journalData(input: UpdateJournalRequest | CreateJournalRequest) {
  const isDraftUpdate = input.publicationStatus === "DRAFT";

  return {
    ...(input.categoryId !== undefined
      ? { categoryId: categoryId(input.categoryId) }
      : {}),
    ...(input.title !== undefined ? { title: input.title } : {}),
    ...(input.sourceUrl !== undefined ? { sourceUrl: input.sourceUrl } : {}),
    ...(input.attachments !== undefined
      ? { attachments: normalizeAttachments(input.attachments) }
      : {}),
    ...(input.evidenceSummary !== undefined
      ? { evidenceSummary: encodeContent(input.evidenceSummary) }
      : {}),
    ...(input.abstract !== undefined
      ? { abstract: encodeContent(input.abstract) }
      : {}),
    ...(input.keyPoints !== undefined
      ? { keyPoints: normalizeKeyPoints(input.keyPoints) as Prisma.InputJsonValue }
      : {}),
    ...(input.accessType !== undefined ? { accessType: input.accessType } : {}),
    ...(input.authorName !== undefined
      ? { authorName: input.authorName }
      : {}),
    ...(input.publisher !== undefined ? { publisher: input.publisher } : {}),
    ...(input.copyrightStatus !== undefined
      ? { copyrightStatus: input.copyrightStatus }
      : {}),
    ...(input.lastReviewed !== undefined
      ? { lastReviewed: new Date(input.lastReviewed) }
      : {}),
    ...(input.publicationStatus !== undefined
      ? { publicationStatus: input.publicationStatus }
      : {}),
    ...(isDraftUpdate ? { publishedAt: null } : {}),
  } satisfies Prisma.JournalUpdateInput;
}

async function atomicJournalUpdate(
  tx: Prisma.TransactionClient,
  journal: JournalModel,
  input: UpdateJournalRequest | PublishJournalRequest,
  data: Prisma.JournalUpdateInput,
) {
  const expected = expectedDate(input.expectedUpdatedAt);
  const nextExpectedMillisecond = expected
    ? new Date(expected.getTime() + 1)
    : null;
  const where = {
    id: journal.id,
    deletedAt: null,
    ...(expected && nextExpectedMillisecond
      ? { updatedAt: { gte: expected, lt: nextExpectedMillisecond } }
      : {}),
  };
  const result = await tx.journal.updateMany({
    where,
    data: { ...data, updatedAt: new Date() },
  });
  if (result.count !== 1) {
    throw new JournalServiceError(
      409,
      "Journal was modified by another user; reload and retry",
    );
  }
}

async function reloadJournal(
  id: bigint,
  tx: Prisma.TransactionClient | typeof prisma = prisma,
) {
  return tx.journal.findUniqueOrThrow({
    where: { id },
    include: journalInclude,
  });
}

export function toJournalDto(journal: JournalModel): JournalDto {
  return {
    id: journalId(journal.id) ?? "",
    categoryId: journalCategoryId(journal.categoryId),
    category: journal.category
      ? toJournalCategoryOptionDto(journal.category)
      : null,
    title: journal.title,
    sourceUrl: journal.sourceUrl,
    attachments: (journal.attachments ?? []) as JournalDto["attachments"],
    evidenceSummary: decodeContent(journal.evidenceSummary) ?? "",
    abstract: decodeContent(journal.abstract) ?? "",
    keyPoints: (journal.keyPoints ?? []) as JournalDto["keyPoints"],
    accessType: journal.accessType,
    authorName: journal.authorName,
    publisher: journal.publisher,
    copyrightStatus: journal.copyrightStatus,
    lastReviewed: journal.lastReviewed.toISOString(),
    contentOwner: journal.authorName,
    publicationStatus: journal.publicationStatus,
    publishedAt: journal.publishedAt?.toISOString() ?? null,
    createdAt: journal.createdAt.toISOString(),
    updatedAt: journal.updatedAt.toISOString(),
    deletedAt: journal.deletedAt?.toISOString() ?? null,
  };
}

export function toJournalListItemDto(journal: JournalModel): JournalListItemDto {
  return {
    id: journalId(journal.id) ?? "",
    title: journal.title,
    categoryId: journalCategoryId(journal.categoryId),
    category: journal.category
      ? toJournalCategoryOptionDto(journal.category)
      : null,
    accessType: journal.accessType,
    contentOwner: journal.authorName,
    publicationStatus: journal.publicationStatus,
    updatedAt: journal.updatedAt.toISOString(),
  };
}

export const journalService = {
  async findPage(
    query: JournalListQuery = DEFAULT_JOURNAL_LIST_QUERY,
  ): Promise<{ journals: JournalModel[]; total: number }> {
    const normalizedQuery = { ...DEFAULT_JOURNAL_LIST_QUERY, ...query };
    const where = journalWhere(normalizedQuery);

    const [journals, total] = await Promise.all([
      prisma.journal.findMany({
        where,
        include: journalInclude,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (normalizedQuery.page - 1) * normalizedQuery.pageSize,
        take: normalizedQuery.pageSize,
      }),
      prisma.journal.count({ where }),
    ]);
    return { journals, total };
  },

  findById(id: string): Promise<JournalModel | null> {
    return prisma.journal.findFirst({
      where: { id: parseJournalCategoryId(id), deletedAt: null },
      include: journalInclude,
    });
  },

  async create(input: CreateJournalRequest): Promise<JournalModel> {
    return prisma.$transaction(
      async (tx) => {
        await assertCategoryAssignable(tx, input.categoryId);
        if (input.publicationStatus === "PUBLISHED") {
          requirePublishReady(input);
        }
        const publicationStatus = input.publicationStatus ?? "DRAFT";
        const savedJournal = await tx.journal.create({
          data: {
            categoryId: categoryId(input.categoryId),
            title: input.title,
            sourceUrl: input.sourceUrl,
            attachments: normalizeAttachments(input.attachments),
            evidenceSummary: encodeContent(input.evidenceSummary),
            abstract: encodeContent(input.abstract),
            keyPoints: normalizeKeyPoints(input.keyPoints) as Prisma.InputJsonValue,
            accessType: input.accessType,
            authorName: input.authorName,
            publisher: input.publisher,
            copyrightStatus: input.copyrightStatus,
            lastReviewed: new Date(input.lastReviewed),
            publicationStatus,
            publishedAt: publicationStatus === "PUBLISHED" ? new Date() : null,
          },
        });

        return reloadJournal(savedJournal.id, tx);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  },

  async update(
    journal: JournalModel,
    input: UpdateJournalRequest,
  ): Promise<JournalModel> {
    return prisma.$transaction(
      async (tx) => {
        await assertCategoryAssignable(tx, input.categoryId);
        await atomicJournalUpdate(tx, journal, input, journalData(input));
        return reloadJournal(journal.id, tx);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  },

  async publish(
    journal: JournalModel,
    input: PublishJournalRequest,
  ): Promise<JournalModel> {
    return prisma.$transaction(
      async (tx) => {
        await assertCategoryAssignable(tx, input.categoryId);
        await atomicJournalUpdate(tx, journal, input, {
          ...journalData(input),
          publicationStatus: "PUBLISHED",
          publishedAt: new Date(),
        });
        return reloadJournal(journal.id, tx);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  },

  softDelete(journal: JournalModel): Promise<JournalModel> {
    return prisma.journal.update({
      where: { id: journal.id },
      data: { deletedAt: new Date() },
      include: journalInclude,
    });
  },
};

function requirePublishReady(input: CreateJournalRequest | PublishJournalRequest) {
  if (
    !input.categoryId ||
    !input.sourceUrl ||
    !input.evidenceSummary ||
    !input.abstract ||
    !input.accessType ||
    !input.authorName ||
    !input.publisher ||
    !input.copyrightStatus
  ) {
    throw new JournalServiceError(
      400,
      "Published journal requires category, source URL, evidence summary, abstract, access type, author, publisher, and copyright status",
    );
  }
}
