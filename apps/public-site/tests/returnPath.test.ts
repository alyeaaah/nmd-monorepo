import assert from "node:assert/strict";
import { test } from "node:test";
import {
  dashboardUrlForReturnPath,
  sanitizeLocalReturnPath
} from "../src/app/auth/login/returnPath";

test("login return paths stay local and include dashboard once", () => {
  assert.equal(sanitizeLocalReturnPath("/dashboard/products?q=one#edit"), "/dashboard/products?q=one#edit");
  assert.equal(sanitizeLocalReturnPath("/products"), "/dashboard/products");
  assert.equal(sanitizeLocalReturnPath("/dashboard"), "/dashboard/");
  assert.equal(sanitizeLocalReturnPath("/dashboard?tab=1"), "/dashboard/?tab=1");
  assert.equal(sanitizeLocalReturnPath("/"), "/dashboard/");
  assert.equal(sanitizeLocalReturnPath(null), "/dashboard/");
  assert.equal(sanitizeLocalReturnPath("/dashboardevil"), "/dashboard/dashboardevil");
  assert.equal(sanitizeLocalReturnPath("//outside.example"), "/dashboard/");
  assert.equal(sanitizeLocalReturnPath("https://outside.example"), "/dashboard/");
  assert.equal(sanitizeLocalReturnPath("/%5Coutside.example"), "/dashboard/");
  assert.equal(
    dashboardUrlForReturnPath("/dashboard/products?q=one", "http://localhost:5174/dashboard"),
    "http://localhost:5174/dashboard/products?q=one"
  );
  // Default post-login landing: always the canonical root with the slash.
  assert.equal(
    dashboardUrlForReturnPath(null, "http://localhost:5174"),
    "http://localhost:5174/dashboard/"
  );
});
