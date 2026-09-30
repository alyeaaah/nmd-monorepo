import assert from "node:assert/strict";
import { test } from "node:test";
import type { StaffUserDto } from "@repo/shared-schema/v1/users";
import {
  formatMfa,
  formatScope,
  staffListQueryFromSearch,
  statusColor,
  updateSearchParams
} from "../src/pages/staff/staffListHelpers";
import {
  isStaffListQuery,
  normalizeStaffListQuery,
  staffKeys
} from "../src/hooks/staff";

test("staffListQueryFromSearch parses search params with defaults and validation", () => {
  const empty = new URLSearchParams("");
  assert.deepEqual(staffListQueryFromSearch(empty), {
    page: 1,
    pageSize: 20
  });

  const valid = new URLSearchParams("page=2&pageSize=50&q=admin&status=Active&role=SuperAdmin");
  assert.deepEqual(staffListQueryFromSearch(valid), {
    page: 2,
    pageSize: 50,
    q: "admin",
    status: "Active",
    role: "SuperAdmin"
  });

  const invalid = new URLSearchParams("page=-1&pageSize=abc&status=Unknown");
  assert.deepEqual(staffListQueryFromSearch(invalid), {
    page: 1,
    pageSize: 20
  });
});

test("updateSearchParams updates, adds, and removes query keys", () => {
  const initial = new URLSearchParams("page=2&status=Active&q=test");
  const updated = updateSearchParams(initial, {
    q: undefined,
    status: "Inactive",
    role: "Manager"
  });

  assert.equal(updated.toString(), "page=2&status=Inactive&role=Manager");
});

test("statusColor maps staff status to tag colors correctly", () => {
  assert.equal(statusColor("Active"), "success");
  assert.equal(statusColor("Waiting"), "processing");
  assert.equal(statusColor("Inactive"), "default");
});

test("formatScope handles all spaces, empty spaces, and selected spaces", () => {
  const dummyStaff: StaffUserDto = {
    id: "123e4567-e89b-12d3-a456-426614174000",
    name: "John Doe",
    email: "john@example.com",
    phone: null,
    staffStatus: "Active",
    roleNames: ["admin"],
    roleLabels: ["Admin"],
    scopeSummary: { type: "all", spaceScopeIds: [] },
    mfa: { required: false, enrolled: false },
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z"
  };

  assert.equal(formatScope(dummyStaff), "All Space");

  const selectedStaff: StaffUserDto = {
    ...dummyStaff,
    scopeSummary: { type: "selected", spaceScopeIds: ["s1", "s2"] }
  };
  assert.equal(formatScope(selectedStaff), "2 selected");

  const emptySelectedStaff: StaffUserDto = {
    ...dummyStaff,
    scopeSummary: { type: "selected", spaceScopeIds: [] }
  };
  assert.equal(formatScope(emptySelectedStaff), "No spaces assigned");
});

test("formatMfa handles not required, required, and enabled MFA states", () => {
  const dummyStaff: StaffUserDto = {
    id: "123e4567-e89b-12d3-a456-426614174000",
    name: "Jane Doe",
    email: "jane@example.com",
    phone: "+123456789",
    staffStatus: "Waiting",
    roleNames: [],
    roleLabels: [],
    scopeSummary: { type: "all", spaceScopeIds: [] },
    mfa: { required: false, enrolled: false },
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z"
  };

  assert.equal(formatMfa(dummyStaff), "Not required");
  assert.equal(formatMfa({ ...dummyStaff, mfa: { required: true, enrolled: false } }), "Required");
  assert.equal(formatMfa({ ...dummyStaff, mfa: { required: true, enrolled: true } }), "Enabled");
});

test("normalizeStaffListQuery sets default values and preserves filters", () => {
  assert.deepEqual(normalizeStaffListQuery(), { page: 1, pageSize: 20 });
  assert.deepEqual(
    normalizeStaffListQuery({ q: "john", status: "Active", page: 3 }),
    { page: 3, pageSize: 20, q: "john", status: "Active" }
  );
});

test("isStaffListQuery predicate identifies staff list react-query keys", () => {
  const listKey = staffKeys.list({ page: 1, pageSize: 20 });
  assert.equal(isStaffListQuery({ queryKey: listKey } as any), true);

  const detailKey = staffKeys.detail("123e4567-e89b-12d3-a456-426614174000");
  assert.equal(isStaffListQuery({ queryKey: detailKey } as any), false);
});
