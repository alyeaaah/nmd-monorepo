import assert from "node:assert/strict";
import { test } from "node:test";
import type { StaffUserDto } from "@repo/shared-schema/v1/users";
import {
  defaultStaffFormValues,
  staffFormSchema,
  toCreateStaffRequest,
  toUpdateStaffRequest,
  valuesFromStaff
} from "../src/pages/staff/staffFormSchema";
import { staffListReturnPath } from "../src/pages/staff/staffNavigation";

const staff: StaffUserDto = {
  id: "00000000-0000-0000-0000-000000000001",
  email: "editor@example.com",
  name: "CMS Editor",
  avatarUrl: null,
  authProvider: "credentials",
  roles: ["cms_editor", "report_viewer"],
  roleLabels: ["CMS Editor", "Report Viewer"],
  emailVerifiedAt: null,
  createdAt: "2026-09-30T00:00:00.000Z",
  updatedAt: "2026-09-30T01:00:00.000Z",
  phone: null,
  staffStatus: "Waiting",
  staffProfile: {
    id: "00000000-0000-0000-0000-000000000002",
    userId: "00000000-0000-0000-0000-000000000001",
    phone: null,
    isEnabled: true,
    onboardingState: "waiting",
    staffStatus: "Waiting",
    invitedAt: "2026-09-30T00:00:00.000Z",
    acceptedAt: null,
    disabledAt: null,
    removedAt: null,
    removalReason: null,
    createdAt: "2026-09-30T00:00:00.000Z",
    updatedAt: "2026-09-30T01:00:00.000Z"
  },
  scopeSummary: { type: "all", spaceScopeIds: [] },
  mfa: { required: true, enrolled: false, verifiedAt: null }
};

test("staff form validation trims names, normalizes email and requires roles", () => {
  assert.equal(staffFormSchema.safeParse(defaultStaffFormValues).success, false);

  const parsed = staffFormSchema.parse({
    ...defaultStaffFormValues,
    name: "  Demo Staff  ",
    email: "DEMO@EXAMPLE.COM ",
    phone: "+62 812 3456 7890",
    roles: ["cms_editor"]
  });

  assert.equal(parsed.name, "Demo Staff");
  assert.equal(parsed.email, "demo@example.com");
  assert.equal(parsed.phone, "+62 812 3456 7890");
});

test("staff payloads submit machine role identifiers and preserve edit assignments", () => {
  const formValues = valuesFromStaff(staff);
  assert.deepEqual(formValues.roles, ["cms_editor", "report_viewer"]);

  const createPayload = toCreateStaffRequest({
    ...formValues,
    email: "NEW@EXAMPLE.COM",
    phone: ""
  });
  assert.equal(createPayload.email, "new@example.com");
  assert.equal(createPayload.phone, null);
  assert.deepEqual(createPayload.roles, ["cms_editor", "report_viewer"]);

  const updatePayload = toUpdateStaffRequest(formValues);
  assert.deepEqual(updatePayload.roles, ["cms_editor", "report_viewer"]);
});

test("staff return path preserves staff-list context and rejects external paths", () => {
  assert.equal(staffListReturnPath(new URLSearchParams("returnTo=%2Fusers%3Fpage%3D2")), "/users?page=2");
  assert.equal(staffListReturnPath(new URLSearchParams("returnTo=https%3A%2F%2Fexample.com")), "/users");
  assert.equal(staffListReturnPath(new URLSearchParams("returnTo=%2Froles")), "/users");
});
