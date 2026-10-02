export {
  createJournalRequestSchema as createJournalSchema,
  journalIdParamSchema,
  journalListQuerySchema,
  publishJournalRequestSchema as publishJournalSchema,
  updateJournalRequestSchema as updateJournalSchema,
} from "@repo/shared-schema";
export type {
  CreateJournalRequest as CreateJournalDto,
  JournalListQuery,
  PublishJournalRequest as PublishJournalDto,
  UpdateJournalRequest as UpdateJournalDto,
} from "@repo/shared-schema";
