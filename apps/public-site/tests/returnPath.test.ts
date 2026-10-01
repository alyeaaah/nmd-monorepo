import assert from "node:assert/strict";
import { test } from "node:test";
import {
  dashboardSessionHandoffUrl,
  dashboardUrlForReturnPath,
  sanitizeLocalReturnPath
} from "../src/app/auth/login/returnPath";

test("login return paths stay local and include dashboard once", () => {
  assert.equal(sanitizeLocalReturnPath("/dashboard/products?q=one#edit"), "/dashboard/products?q=one#edit");
  assert.equal(sanitizeLocalReturnPath("/products"), "/dashboard/products");
  assert.equal(sanitizeLocalReturnPath("/dashboard"), "/dashboard");
  assert.equal(sanitizeLocalReturnPath("//outside.example"), "/dashboard");
  assert.equal(sanitizeLocalReturnPath("https://outside.example"), "/dashboard");
  assert.equal(sanitizeLocalReturnPath("/%5Coutside.example"), "/dashboard");
  assert.equal(
    dashboardUrlForReturnPath("/dashboard/products?q=one", "http://localhost:5174/dashboard"),
    "http://localhost:5174/dashboard/products?q=one"
  );
  assert.equal(
    dashboardSessionHandoffUrl("encrypted.value", "http://localhost:5174/dashboard"),
    "http://localhost:5174/dashboard/session?session=encrypted.value"
  );
});
