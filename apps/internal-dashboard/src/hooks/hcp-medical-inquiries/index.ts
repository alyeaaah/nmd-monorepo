import { makeEndpoint, parametersBuilder } from "@zodios/core";
import { ZodiosHooks } from "@zodios/react";
import {
  createHcpMedicalInquiryRequestSchema,
  dataResponseSchema,
  safetyMedicalDtoSchema,
} from "@repo/shared-schema";
import { createAuthenticatedZodiosClient } from "../../lib/apiClient";

const CreateHcpMedicalInquiryApi = makeEndpoint({
  method: "post",
  path: "/api/v1/hcp/medical-inquiries",
  alias: "createHcpMedicalInquiry",
  parameters: parametersBuilder().addBody(createHcpMedicalInquiryRequestSchema).build(),
  response: dataResponseSchema(safetyMedicalDtoSchema),
});

const client = createAuthenticatedZodiosClient([CreateHcpMedicalInquiryApi] as const);
const hooks = new ZodiosHooks("hcp-medical-inquiries", client);

export function useCreateHcpMedicalInquiry() {
  return hooks.useCreateHcpMedicalInquiry(undefined, {
    meta: { showGlobalLoading: false },
  });
}
