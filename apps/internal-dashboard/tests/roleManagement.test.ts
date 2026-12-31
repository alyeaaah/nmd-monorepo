import assert from "node:assert/strict";
import { test } from "node:test";
import type { PermissionCode } from "@repo/shared-schema/v1/permissions";
import {
  defaultRoleFormValues,
  roleFormSchema,
  roleNameFromLabel,
  toCreateRoleRequest,
  toUpdateRoleRequest
} from "../src/pages/roles/roleFormSchema";
import { roleListReturnPath } from "../src/pages/roles/roleNavigation";
import {
  resourcePermissionState,
  toggleAllResourcePermissions,
  togglePermissionCode
} from "../src/pages/roles/rolePermissionMatrix";

const productResource = {
  resource: "products",
  codes: [
    "products.view",
    "products.create",
    "products.update",
    "products.delete"
  ] as PermissionCode[]
};

test("role form validation rejects empty names and allows zero permissions", () => {
  assert.equal(roleFormSchema.safeParse({ ...defaultRoleFormValues, label: "   " }).success, false);

  const parsed = roleFormSchema.parse({
    label: "Viewer",
    description: "",
    isActive: true,
    permissions: []
  });
  assert.deepEqual(parsed.permissions, []);
});

test("create payload derives a stable hidden machine name and update omits name", () => {
  assert.equal(roleNameFromLabel("123 NMD Access!!"), "role_123_nmd_access");

  const createPayload = toCreateRoleRequest({
    label: "Product Editor",
    description: "  ",
    isActive: true,
    permissions: ["products.view", "products.update"]
  });
  assert.equal(createPayload.name, "product_editor");
  assert.equal(createPayload.description, null);

  const updatePayload = toUpdateRoleRequest({
    label: "Renamed Editor",
    description: "Updated",
    isActive: false,
    permissions: []
  });
  assert.deepEqual(Object.keys(updatePayload).sort(), [
    "description",
    "isActive",
    "label",
    "permissions"
  ]);
});

test("edit payload replaces permissions without changing the immutable machine name", () => {
  const updatePayload = toUpdateRoleRequest({
    label: "Product Publisher",
    description: "",
    isActive: true,
    permissions: ["products.view", "products.update", "news.view"]
  });

  assert.equal("name" in updatePayload, false);
  assert.equal(updatePayload.description, null);
  assert.deepEqual(updatePayload.permissions, ["news.view", "products.update", "products.view"]);
});

test("permission validation rejects write grants without view", () => {
  const parsed = roleFormSchema.safeParse({
    label: "Unsafe Editor",
    description: "",
    isActive: true,
    permissions: ["products.update"]
  });

  assert.equal(parsed.success, false);
});

test("permission toggles enforce view dependency and unique codes", () => {
  assert.deepEqual(
    togglePermissionCode([], productResource, "products.update", true),
    ["products.update", "products.view"]
  );
  assert.deepEqual(
    togglePermissionCode(
      ["products.view", "products.update"],
      productResource,
      "products.update",
      false
    ),
    ["products.view"]
  );
  assert.deepEqual(
    togglePermissionCode(
      ["products.view", "products.create", "products.update"],
      productResource,
      "products.view",
      false
    ),
    []
  );
});

test("resource All state is checked, indeterminate and resource-scoped", () => {
  assert.deepEqual(
    resourcePermissionState(["products.view"], productResource.codes),
    { checked: false, indeterminate: true }
  );
  assert.deepEqual(
    resourcePermissionState(productResource.codes, productResource.codes),
    { checked: true, indeterminate: false }
  );
  assert.deepEqual(
    toggleAllResourcePermissions(["roles.view"], productResource.codes, true),
    ["products.create", "products.delete", "products.update", "products.view", "roles.view"]
  );
  assert.deepEqual(
    toggleAllResourcePermissions(
      ["products.view", "products.update", "roles.view"],
      productResource.codes,
      false
    ),
    ["roles.view"]
  );
});

test("return path preserves role-list context and rejects external paths", () => {
  assert.equal(roleListReturnPath(new URLSearchParams("returnTo=%2Froles%3Fpage%3D2")), "/roles?page=2");
  assert.equal(roleListReturnPath(new URLSearchParams("returnTo=https%3A%2F%2Fexample.com")), "/roles");
  assert.equal(roleListReturnPath(new URLSearchParams("returnTo=%2Fusers")), "/roles");
});

test("news image upload is assignable without product or publication permissions", () => {
  const newsroom = { resource: "news", codes: ["news.view", "news.update", "news.publish", "news.upload"] as PermissionCode[] };
  assert.deepEqual(togglePermissionCode([], newsroom, "news.upload", true), ["news.upload", "news.view"]);
  assert.deepEqual(togglePermissionCode(["news.view", "news.upload"], newsroom, "news.view", false), []);
  assert.equal(roleFormSchema.safeParse({ label:"Uploader", description:"", isActive:true, permissions:["news.upload"] }).success, false);
  assert.deepEqual(roleFormSchema.parse({ label:"Uploader", description:"", isActive:true, permissions:["news.view","news.upload"] }).permissions, ["news.upload","news.view"]);
});
