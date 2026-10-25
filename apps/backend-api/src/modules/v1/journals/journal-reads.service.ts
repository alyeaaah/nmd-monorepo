import { runInTransaction } from "../../../config/transaction";
import { prisma } from "../../../config/prisma";
import { JournalServiceError } from "./journals.service";

export const journalReadsService = {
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
