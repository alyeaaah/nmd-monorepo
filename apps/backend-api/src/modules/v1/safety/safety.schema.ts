export {
  changeSafetyReportStatusRequestSchema as changeSafetyReportStatusSchema,
  sendSafetyMedicalResponseRequestSchema,
  safetyMedicalListQuerySchema,
  safetyReportIdParamSchema,
  safetyReportListQuerySchema,
  updateSafetyReportRequestSchema as updateSafetyReportSchema,
} from "@repo/shared-schema";
export type {
  ChangeSafetyReportStatusRequest as ChangeSafetyReportStatusDto,
  SendSafetyMedicalResponseRequest,
  SafetyMedicalListQuery,
  SafetyReportListQuery,
  UpdateSafetyReportRequest as UpdateSafetyReportDto,
} from "@repo/shared-schema";
