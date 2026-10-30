import { makeEndpoint, parametersBuilder } from "@zodios/core";
import { ZodiosHooks } from "@zodios/react";
import type { QueryClient } from "@tanstack/react-query";
import {
  createHcpMedicalInquiryRequestSchema,
  dataResponseSchema,
  hcpMedicalInquiryListQuerySchema,
  replyHcpMedicalInquiryRequestSchema,
  safetyMedicalDetailDtoSchema,
  safetyMedicalDtoSchema,
  safetyMedicalListResponseSchema,
  safetyReportIdParamSchema,
  createHcpMedicalUploadRequestSchema,
  safetyAttachmentDownloadDtoSchema,
  safetyUploadDtoSchema,
  type HcpMedicalInquiryListQuery,
} from "@repo/shared-schema";
import { createAuthenticatedZodiosClient } from "../../lib/apiClient";

const listQueryShape = hcpMedicalInquiryListQuerySchema.shape;

const CreateHcpMedicalInquiryApi = makeEndpoint({
  method: "post",
  path: "/api/v1/hcp/medical-inquiries",
  alias: "createHcpMedicalInquiry",
  parameters: parametersBuilder()
    .addBody(createHcpMedicalInquiryRequestSchema)
    .build(),
  response: dataResponseSchema(safetyMedicalDtoSchema),
});

const ListHcpMedicalInquiriesApi = makeEndpoint({
  method: "get",
  path: "/api/v1/hcp/medical-inquiries",
  alias: "listHcpMedicalInquiries",
  parameters: parametersBuilder()
    .addQuery("page", listQueryShape.page)
    .addQuery("pageSize", listQueryShape.pageSize)
    .addQuery("q", listQueryShape.q)
    .addQuery("status", listQueryShape.status)
    .build(),
  response: safetyMedicalListResponseSchema,
});

const GetHcpMedicalInquiryApi = makeEndpoint({
  method: "get",
  path: "/api/v1/hcp/medical-inquiries/:id",
  alias: "getHcpMedicalInquiry",
  parameters: parametersBuilder()
    .addPath("id", safetyReportIdParamSchema)
    .build(),
  response: dataResponseSchema(safetyMedicalDetailDtoSchema),
});

const ReplyHcpMedicalInquiryApi = makeEndpoint({
  method: "post",
  path: "/api/v1/hcp/medical-inquiries/:id/replies",
  alias: "replyHcpMedicalInquiry",
  parameters: parametersBuilder()
    .addPath("id", safetyReportIdParamSchema)
    .addBody(replyHcpMedicalInquiryRequestSchema)
    .build(),
  response: dataResponseSchema(safetyMedicalDetailDtoSchema),
});

const CreateHcpMedicalUploadApi = makeEndpoint({
  method: "post",
  path: "/api/v1/hcp/medical-inquiries/uploads",
  alias: "createHcpMedicalUpload",
  parameters: parametersBuilder()
    .addBody(createHcpMedicalUploadRequestSchema)
    .build(),
  response: dataResponseSchema(safetyUploadDtoSchema),
});

const CreateHcpMedicalAttachmentDownloadApi = makeEndpoint({
  method: "post",
  path: "/api/v1/hcp/medical-inquiries/:id/attachments/:attachmentId/download",
  alias: "createHcpMedicalAttachmentDownload",
  parameters: parametersBuilder()
    .addPath("id", safetyReportIdParamSchema)
    .addPath("attachmentId", safetyReportIdParamSchema)
    .build(),
  response: dataResponseSchema(safetyAttachmentDownloadDtoSchema),
});

const client = createAuthenticatedZodiosClient([
  CreateHcpMedicalInquiryApi,
  ListHcpMedicalInquiriesApi,
  GetHcpMedicalInquiryApi,
  ReplyHcpMedicalInquiryApi,
  CreateHcpMedicalUploadApi,
  CreateHcpMedicalAttachmentDownloadApi,
] as const);
const hooks = new ZodiosHooks("hcp-medical-inquiries", client);

export function useCreateHcpMedicalInquiry() {
  return hooks.useCreateHcpMedicalInquiry(undefined, {
    meta: { showGlobalLoading: false },
  });
}

export function useHcpMedicalInquiryList(
  query: Partial<HcpMedicalInquiryListQuery>,
) {
  return hooks.useListHcpMedicalInquiries(
    {
      queries: {
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 10,
        ...(query.q ? { q: query.q } : {}),
        ...(query.status ? { status: query.status } : {}),
      },
    },
    { keepPreviousData: true },
  );
}

/** Requests where a representative replied and the HCP has not answered yet. */
export function useHcpMedicalInquiriesAwaitingReply(enabled: boolean) {
  return hooks.useListHcpMedicalInquiries(
    { queries: { page: 1, pageSize: 1, status: "responded" } },
    { enabled, staleTime: 60_000, meta: { showGlobalLoading: false } },
  );
}

export function useHcpMedicalInquiryDetail(id: string | undefined) {
  return hooks.useGetHcpMedicalInquiry(
    { params: { id: id ?? "0" } },
    { enabled: Boolean(id) },
  );
}

export function useReplyHcpMedicalInquiry(id: string) {
  return hooks.useReplyHcpMedicalInquiry({ params: { id } });
}

/** Refreshes the list, the menu badge and the detail after a reply. */
export function refreshHcpMedicalInquiries(queryClient: QueryClient) {
  return queryClient.invalidateQueries({
    predicate: (query) => {
      const key = query.queryKey[0];
      return Boolean(
        key &&
        typeof key === "object" &&
        "api" in key &&
        key.api === "hcp-medical-inquiries",
      );
    },
  });
}

/** Signed slot for uploading one reply attachment straight to private storage. */
export async function createHcpMedicalUpload(file: File) {
  const response = await client.createHcpMedicalUpload({
    fileName: file.name,
    byteSize: file.size,
  });
  return response.data;
}

/** Short-lived (5 min) link for a file in one of the HCP's own requests. */
export async function createHcpMedicalAttachmentDownload(
  id: string,
  attachmentId: string,
) {
  const response = await client.createHcpMedicalAttachmentDownload(undefined, {
    params: { id, attachmentId },
  });
  return response.data;
}
