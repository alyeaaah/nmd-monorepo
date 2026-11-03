import { makeEndpoint, parametersBuilder } from "@zodios/core";
import { z } from "zod";
import {
  createDosageFormRequestSchema,
  dataResponseSchema,
  dosageFormDtoSchema,
} from "@repo/shared-schema";

const ListDosageFormsApi = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/dosage-forms",
  alias: "listDosageForms",
  response: dataResponseSchema(z.array(dosageFormDtoSchema)),
});

const CreateDosageFormApi = makeEndpoint({
  method: "post",
  path: "/api/v1/admin/dosage-forms",
  alias: "createDosageForm",
  parameters: parametersBuilder().addBody(createDosageFormRequestSchema).build(),
  response: dataResponseSchema(dosageFormDtoSchema),
});

const DeleteDosageFormApi = makeEndpoint({
  method: "delete",
  path: "/api/v1/admin/dosage-forms/:id",
  alias: "deleteDosageForm",
  response: dataResponseSchema(dosageFormDtoSchema),
});

export const DosageFormApiEndpoints = [
  ListDosageFormsApi,
  CreateDosageFormApi,
  DeleteDosageFormApi,
] satisfies [
  typeof ListDosageFormsApi,
  typeof CreateDosageFormApi,
  typeof DeleteDosageFormApi,
];
