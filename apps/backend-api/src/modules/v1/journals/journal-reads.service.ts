import { runInTransaction } from "../../../config/transaction";
import { prisma } from "../../../config/prisma";
import { JournalServiceError } from "./journals.service";

export const journalReadsService = {
  /** The user's most recently read, still-published journals. */
  async recent(userId: string, limit = 5) {
    const reads = await prisma.journalRead.findMany({
      where: { userId, journal: { deletedAt: null, publicationStatus: "PUBLISHED" } },
      orderBy: { readAt: "desc" },
      take: limit,
      select: { readAt: true, journal: { select: { id: true, title: true } } },
    });
    return reads.map((read) => ({
      journalId: read.journal.id.toString(),
      title: read.journal.title,
      readAt: read.readAt.toISOString(),
    }));
  },

  async get(userId: string, journalId: string) {
    const id = BigInt(journalId);
    const published = await prisma.journal.count({
      where: { id, deletedAt: null, publicationStatus: "PUBLISHED" },
    });
    if (!published) throw new JournalServiceError(404, "Journal not found");
    const read = await prisma.journalRead.findUnique({
      where: { userId_journalId: { userId, journalId: id } },
    });
    return {
      isRead: Boolean(read),
      readAt: read?.readAt.toISOString() ?? null,
    };
  },

  async set(userId: string, journalId: string, isRead: boolean) {
    return runInTransaction(async (tx) => {
      const id = BigInt(journalId);
      const published = await tx.journal.count({
        where: { id, deletedAt: null, publicationStatus: "PUBLISHED" },
      });
      if (!published) throw new JournalServiceError(404, "Journal not found");
      const key = { userId, journalId: id };
      if (!isRead) {
        await tx.journalRead.deleteMany({ where: key });
        return { isRead: false, readAt: null };
      }
      const read = await tx.journalRead.upsert({
        where: { userId_journalId: key },
        create: key,
        update: {},
      });
      return { isRead: true, readAt: read.readAt.toISOString() };
    });
  },
};
