import assert from "node:assert/strict";
import { test } from "node:test";
import {
  formatCategoryName,
  formatDosageForm,
  formatProductType,
  productListQueryFromSearch,
  productTypeFilterFromTypes,
  productTypesFromFilter,
  publicationColor,
  statusColor,
  updateSearchParams,
} from "../src/pages/products/productListHelpers";
import {
  isProductListQuery,
  normalizeProductListQuery,
  productsKeys,
} from "../src/hooks/products";

test("productListQueryFromSearch parses search params with defaults and validation", () => {
  const empty = new URLSearchParams("");
  assert.deepEqual(productListQueryFromSearch(empty), {
    page: 1,
    pageSize: 20,
  });

  const valid = new URLSearchParams(
    "page=2&pageSize=50&q=paracetamol&categoryId=7&publicationStatus=PUBLISHED",
  );
  assert.deepEqual(productListQueryFromSearch(valid), {
    page: 2,
    pageSize: 50,
    q: "paracetamol",
    categoryId: "7",
    publicationStatus: "PUBLISHED",
  });

  const invalid = new URLSearchParams(
    "page=-1&pageSize=abc&publicationStatus=Unknown",
  );
  assert.deepEqual(productListQueryFromSearch(invalid), {
    page: 1,
    pageSize: 20,
  });
});

test("productListQueryFromSearch maps the type filter, defaulting to internal", () => {
  assert.equal(productListQueryFromSearch(new URLSearchParams("")).type, undefined);
  assert.equal(
    productListQueryFromSearch(new URLSearchParams("type=internal")).type,
    undefined,
  );
  assert.deepEqual(
    productListQueryFromSearch(new URLSearchParams("type=external")).type,
    ["external"],
  );
  assert.deepEqual(
    productListQueryFromSearch(new URLSearchParams("type=all")).type,
    ["internal", "external"],
  );
  assert.equal(
    productListQueryFromSearch(new URLSearchParams("type=partner")).type,
    undefined,
  );
});

test("product type filter round-trips between select value and API types", () => {
  assert.equal(productTypeFilterFromTypes(undefined), "internal");
  assert.equal(productTypeFilterFromTypes(["internal"]), "internal");
  assert.equal(productTypeFilterFromTypes(["external"]), "external");
  assert.equal(productTypeFilterFromTypes(["external", "internal"]), "all");
  assert.deepEqual(productTypesFromFilter("all"), ["internal", "external"]);
  assert.deepEqual(productTypesFromFilter("external"), ["external"]);
  assert.equal(formatProductType("external"), "External");
  assert.equal(formatProductType("internal"), "Internal");
});

test("updateSearchParams updates, adds, and removes query keys", () => {
  const initial = new URLSearchParams("page=2&publicationStatus=DRAFT&q=test");
  const updated = updateSearchParams(initial, {
    q: undefined,
    publicationStatus: "PUBLISHED",
    categoryId: "7",
  });

  assert.equal(
    updated.toString(),
    "page=2&publicationStatus=PUBLISHED&categoryId=7",
  );
});

test("statusColor maps active/inactive to tag colors", () => {
  assert.equal(statusColor(true), "success");
  assert.equal(statusColor(false), "default");
});

test("publicationColor maps draft/published to tag colors", () => {
  assert.equal(publicationColor("PUBLISHED"), "processing");
  assert.equal(publicationColor("DRAFT"), "warning");
});

test("formatDosageForm renders honest placeholder for missing dosage", () => {
  assert.equal(formatDosageForm(null), "-");
  assert.equal(formatDosageForm({ name: "Tablet" }), "Tablet");
  assert.equal(formatDosageForm({ name: "Capsule" }), "Capsule");
});

test("formatCategoryName renders honest placeholder for missing category", () => {
  assert.equal(formatCategoryName(null), "-");
  assert.equal(formatCategoryName(undefined), "-");
  assert.equal(formatCategoryName({ name: "Analgesic" }), "Analgesic");
});

test("normalizeProductListQuery sets default values and preserves filters", () => {
  assert.deepEqual(normalizeProductListQuery(), {
    page: 1,
    pageSize: 20,
    type: ["internal"],
  });
  assert.deepEqual(
    normalizeProductListQuery({
      q: "para",
      publicationStatus: "DRAFT",
      isActive: false,
      categoryId: "3",
      page: 3,
    }),
    {
      page: 3,
      pageSize: 20,
      type: ["internal"],
      q: "para",
      categoryId: "3",
      publicationStatus: "DRAFT",
      isActive: false,
    },
  );
});

test("isProductListQuery predicate identifies product list react-query keys", () => {
  const listKey = productsKeys.list({ page: 1, pageSize: 20 });
  assert.equal(isProductListQuery({ queryKey: listKey } as any), true);

  const detailKey = productsKeys.detail("7");
  assert.equal(isProductListQuery({ queryKey: detailKey } as any), false);
});
