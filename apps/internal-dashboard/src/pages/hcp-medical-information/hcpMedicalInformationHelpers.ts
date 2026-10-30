import type { SafetyMedicalStatus } from "@repo/shared-schema/v1";

/**
 * Statuses worded from the HCP's side of the conversation (admins see the
 * same values from Dexa's side):
 * - "responded": a representative replied, so the HCP's answer is awaited.
 * - "awaiting-response": the HCP replied and now waits for the representative.
 */
export function hcpMedicalStatusLabel(status: SafetyMedicalStatus) {
  if (status === "responded") return "Waiting Response";
  if (status === "awaiting-response") return "Responded";
  if (status === "closed") return "Closed";
  return "New";
}

export function hcpMedicalStatusColor(status: SafetyMedicalStatus) {
  if (status === "responded") return "orange";
  if (status === "awaiting-response") return "green";
  if (status === "closed") return "default";
  return "blue";
}

export const hcpMedicalStatusOptions: {
  value: SafetyMedicalStatus | "all";
  label: string;
}[] = [
  { value: "all", label: "All Status" },
  { value: "new", label: hcpMedicalStatusLabel("new") },
  { value: "responded", label: hcpMedicalStatusLabel("responded") },
  {
    value: "awaiting-response",
    label: hcpMedicalStatusLabel("awaiting-response"),
  },
  { value: "closed", label: hcpMedicalStatusLabel("closed") },
];

/** The HCP may answer only right after a representative replied. */
export function hcpCanRespond(status: SafetyMedicalStatus) {
  return status === "responded";
}
