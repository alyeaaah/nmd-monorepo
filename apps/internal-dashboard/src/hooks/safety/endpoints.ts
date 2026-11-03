import { makeEndpoint, parametersBuilder } from "@zodios/core";
import {
  changeSafetyReportStatusRequestSchema,
  createSafetyReportLogCommentRequestSchema,
  dataResponseSchema,
  safetyMedicalListQuerySchema,
  safetyMedicalListResponseSchema,
  safetyMedicalDetailDtoSchema,
  safetyAttachmentDownloadDtoSchema,
  safetyReportDetailDtoSchema,
  safetyReportIdParamSchema,
  safetyReportListQuerySchema,
  safetyReportListResponseSchema,
  sendSafetyMedicalResponseRequestSchema,
  closeSafetyMedicalRequestSchema,
  updateSafetyReportRequestSchema,
} from "@repo/shared-schema";

const listQueryShape = safetyReportListQuerySchema.shape;
const medicalListQueryShape = safetyMedicalListQuerySchema.shape;

const ListSafetyReportsApi = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/safety/reports",
  alias: "listSafetyReports",
  parameters: parametersBuilder()
    .addQuery("type", listQueryShape.type)
    .addQuery("q", listQueryShape.q)
    .addQuery("status", listQueryShape.status)
    .addQuery("createdFrom", listQueryShape.createdFrom)
    .addQuery("page", listQueryShape.page)
    .addQuery("pageSize", listQueryShape.pageSize)
    .addQuery("sortBy", listQueryShape.sortBy)
    .addQuery("sortOrder", listQueryShape.sortOrder)
    .build(),
  response: safetyReportListResponseSchema,
});

const GetSafetyReportApi = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/safety/reports/:id",
  alias: "getSafetyReport",
  parameters: parametersBuilder()
    .addPath("id", safetyReportIdParamSchema)
    .build(),
  response: dataResponseSchema(safetyReportDetailDtoSchema),
});

const UpdateSafetyReportApi = makeEndpoint({
  method: "patch",
  path: "/api/v1/admin/safety/reports/:id",
  alias: "updateSafetyReport",
  parameters: parametersBuilder()
    .addPath("id", safetyReportIdParamSchema)
    .addBody(updateSafetyReportRequestSchema)
    .build(),
  response: dataResponseSchema(safetyReportDetailDtoSchema),
});

const ChangeSafetyReportStatusApi = makeEndpoint({
  method: "post",
  path: "/api/v1/admin/safety/reports/:id/status",
  alias: "changeSafetyReportStatus",
  parameters: parametersBuilder()
    .addPath("id", safetyReportIdParamSchema)
    .addBody(changeSafetyReportStatusRequestSchema)
    .build(),
  response: dataResponseSchema(safetyReportDetailDtoSchema),
});

const CreateSafetyReportLogCommentApi = makeEndpoint({
  method: "post",
  path: "/api/v1/admin/safety/reports/:id/logs/:logId/comments",
  alias: "createSafetyReportLogComment",
  parameters: parametersBuilder()
    .addPath("id", safetyReportIdParamSchema)
    .addPath("logId", safetyReportIdParamSchema)
    .addBody(createSafetyReportLogCommentRequestSchema)
    .build(),
  response: dataResponseSchema(safetyReportDetailDtoSchema),
});

const CreateSafetyAttachmentDownloadApi = makeEndpoint({
  method: "post",
  path: "/api/v1/admin/safety/reports/:id/attachments/:attachmentId/download",
  alias: "createSafetyAttachmentDownload",
  parameters: parametersBuilder()
    .addPath("id", safetyReportIdParamSchema)
    .addPath("attachmentId", safetyReportIdParamSchema)
    .build(),
  response: dataResponseSchema(safetyAttachmentDownloadDtoSchema),
});

const CreateSafetyMedicalAttachmentDownloadApi = makeEndpoint({
  method: "post",
  path: "/api/v1/admin/safety/medical-information/:id/attachments/:attachmentId/download",
  alias: "createSafetyMedicalAttachmentDownload",
  parameters: parametersBuilder()
    .addPath("id", safetyReportIdParamSchema)
    .addPath("attachmentId", safetyReportIdParamSchema)
    .build(),
  response: dataResponseSchema(safetyAttachmentDownloadDtoSchema),
});

const ListSafetyMedicalApi = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/safety/medical-information",
  alias: "listSafetyMedical",
  parameters: parametersBuilder()
    .addQuery("q", medicalListQueryShape.q)
    .addQuery("status", medicalListQueryShape.status)
    .addQuery("createdFrom", medicalListQueryShape.createdFrom)
    .addQuery("page", medicalListQueryShape.page)
    .addQuery("pageSize", medicalListQueryShape.pageSize)
    .addQuery("sortBy", medicalListQueryShape.sortBy)
    .addQuery("sortOrder", medicalListQueryShape.sortOrder)
    .build(),
  response: safetyMedicalListResponseSchema,
});

const GetSafetyMedicalApi = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/safety/medical-information/:id",
  alias: "getSafetyMedical",
  parameters: parametersBuilder()
    .addPath("id", safetyReportIdParamSchema)
    .build(),
  response: dataResponseSchema(safetyMedicalDetailDtoSchema),
});

const SendSafetyMedicalResponseApi = makeEndpoint({
  method: "post",
  path: "/api/v1/admin/safety/medical-information/:id/respond",
  alias: "sendSafetyMedicalResponse",
  parameters: parametersBuilder()
    .addPath("id", safetyReportIdParamSchema)
    .addBody(sendSafetyMedicalResponseRequestSchema)
    .build(),
  response: dataResponseSchema(safetyMedicalDetailDtoSchema),
});

const CloseSafetyMedicalApi = makeEndpoint({
  method: "post",
  path: "/api/v1/admin/safety/medical-information/:id/close",
  alias: "closeSafetyMedical",
  parameters: parametersBuilder()
    .addPath("id", safetyReportIdParamSchema)
    .addBody(closeSafetyMedicalRequestSchema)
    .build(),
  response: dataResponseSchema(safetyMedicalDetailDtoSchema),
});

export const SafetyReportsApiEndpoints = [
  ListSafetyReportsApi,
  GetSafetyReportApi,
  UpdateSafetyReportApi,
  ChangeSafetyReportStatusApi,
  CreateSafetyReportLogCommentApi,
  CreateSafetyAttachmentDownloadApi,
  CreateSafetyMedicalAttachmentDownloadApi,
  ListSafetyMedicalApi,
  GetSafetyMedicalApi,
  SendSafetyMedicalResponseApi,
  CloseSafetyMedicalApi,
] satisfies [
  typeof ListSafetyReportsApi,
  typeof GetSafetyReportApi,
  typeof UpdateSafetyReportApi,
  typeof ChangeSafetyReportStatusApi,
  typeof CreateSafetyReportLogCommentApi,
  typeof CreateSafetyAttachmentDownloadApi,
  typeof CreateSafetyMedicalAttachmentDownloadApi,
  typeof ListSafetyMedicalApi,
  typeof GetSafetyMedicalApi,
  typeof SendSafetyMedicalResponseApi,
  typeof CloseSafetyMedicalApi,
];
