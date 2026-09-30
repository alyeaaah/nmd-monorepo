import assert from "node:assert/strict";
import { test } from "node:test";
import type { ProductDto } from "@repo/shared-schema/v1";
import {
  defaultProductFormValues,
  dosageFormLabels,
  productFormSchema,
  toCreateProductRequest,
  toUpdateProductRequest,
  valuesFromProduct,
} from "../src/pages/products/productFormSchema";
import { productListReturnPath } from "../src/pages/products/productNavigation";

const product: ProductDto = {
  id: "00000000-0000-0000-0000-000000000001",
  categoryId: "42",
  category: {
    id: "42",
    name: "Analgesic",
    description: null,
    status: true,
    createdAt: "2026-09-30T00:00:00.000Z",
    updatedAt: "2026-09-30T00:00:00.000Z",
    deletedAt: null,
  },
  name: "Paracetamol 500mg",
  dosageForm: "tablet",
  isActive: true,
  publicationStatus: "DRAFT",
  publishedAt: null,
  indication: "Fever and mild pain relief.",
  composition: "Paracetamol 500mg",
  package: "Box of 10 strips",
  flavour: null,
  atcClassification: "N02BE01",
  dosages: [],
  images: [],
  warnings: [],
  createdAt: "2026-09-30T00:00:00.000Z",
  updatedAt: "2026-09-30T01:00:00.000Z",
  deletedAt: null,
};

test("product form validation trims name and normalizes empty detail fields to null", () => {
  assert.equal(
    productFormSchema.safeParse(defaultProductFormValues).success,
    false,
  );

  const parsed = productFormSchema.parse({
    ...defaultProductFormValues,
    name: "  Paracetamol  ",
    categoryId: "42",
    dosageForm: "tablet",
    indication: "",
    composition: " ",
    package: "",
    flavour: "",
    atcClassification: "",
  });

  assert.equal(parsed.name, "Paracetamol");
  assert.equal(parsed.categoryId, "42");
  assert.equal(parsed.dosageForm, "tablet");
  assert.equal(parsed.indication, null);
  assert.equal(parsed.composition, null);
  assert.equal(parsed.package, null);
  assert.equal(parsed.flavour, null);
  assert.equal(parsed.atcClassification, null);
});

test("dosage form labels expose friendly names for contract values", () => {
  assert.equal(dosageFormLabels.tablet, "Tablet");
  assert.equal(dosageFormLabels.syrup, "Syrup");
});

test("valuesFromProduct hydrates existing data faithfully", () => {
  const values = valuesFromProduct(product);
  assert.equal(values.name, "Paracetamol 500mg");
  assert.equal(values.categoryId, "42");
  assert.equal(values.dosageForm, "tablet");
  assert.equal(values.isActive, true);
  assert.equal(values.indication, "Fever and mild pain relief.");
  assert.equal(values.flavour, null);
});

test("valuesFromProduct defaults missing category/dosage/detail fields", () => {
  const values = valuesFromProduct({
    ...product,
    categoryId: null,
    category: null,
    dosageForm: null,
    indication: null,
    composition: null,
    package: null,
    flavour: null,
    atcClassification: null,
  });

  assert.equal(values.categoryId, null);
  assert.equal(values.dosageForm, null);
  assert.equal(values.indication, null);
  assert.equal(values.atcClassification, null);
});

test("create payload maps form values to the DTO contract", () => {
  const payload = toCreateProductRequest({
    ...valuesFromProduct(product),
    indication: "",
    flavour: "",
  });

  assert.equal(payload.name, "Paracetamol 500mg");
  assert.equal(payload.categoryId, "42");
  assert.equal(payload.dosageForm, "tablet");
  assert.equal(payload.indication, undefined);
  assert.equal(payload.flavour, undefined);
});

test("update payload maps form values and drops undefined optional fields", () => {
  const payload = toUpdateProductRequest(valuesFromProduct(product));
  assert.equal(payload.name, "Paracetamol 500mg");
  assert.equal(payload.atcClassification, "N02BE01");
  assert.equal("expectedUpdatedAt" in payload, false);
});

test("product return path preserves product-list context and rejects external paths", () => {
  assert.equal(
    productListReturnPath(
      new URLSearchParams("returnTo=%2Fproducts%3Fpage%3D2"),
    ),
    "/products?page=2",
  );
  assert.equal(
    productListReturnPath(
      new URLSearchParams("returnTo=https%3A%2F%2Fexample.com"),
    ),
    "/products",
  );
  assert.equal(
    productListReturnPath(new URLSearchParams("returnTo=%2Froles")),
    "/products",
  );
});
