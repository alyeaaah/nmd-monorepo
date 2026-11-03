export {
  changeSafetyReportStatusRequestSchema as changeSafetyReportStatusSchema,
  closeSafetyMedicalRequestSchema,
  createSafetyReportLogCommentRequestSchema as createSafetyReportLogCommentSchema,
  sendSafetyMedicalResponseRequestSchema,
  safetyMedicalListQuerySchema,
  safetyReportIdParamSchema,
  safetyReportListQuerySchema,
  updateSafetyReportRequestSchema as updateSafetyReportSchema,
} from "@repo/shared-schema";
export type {
  ChangeSafetyReportStatusRequest as ChangeSafetyReportStatusDto,
  CloseSafetyMedicalRequest,
  SendSafetyMedicalResponseRequest,
  SafetyMedicalListQuery,
  SafetyReportListQuery,
  UpdateSafetyReportRequest as UpdateSafetyReportDto,
} from "@repo/shared-schema";
