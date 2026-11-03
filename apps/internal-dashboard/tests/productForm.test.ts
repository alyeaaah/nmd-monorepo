import assert from "node:assert/strict";
import { test } from "node:test";
import type { ProductDto } from "@repo/shared-schema/v1";
import {
  assessPublishReadiness,
  defaultProductFormValues,
  emptyDosageCard,
  emptyImageCard,
  emptyWarningCard,
  INITIAL_DOSAGE_CARDS,
  INITIAL_WARNING_CARDS,
  MAX_IMAGES,
  MAX_DOSAGES,
  MAX_WARNINGS,
  productFormSchema,
  productTypeLabels,
  richTextFromStored,
  toCreateProductRequest,
  toPublishProductRequest,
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
  type: "internal",
  dosageFormId: "20000000-0000-4000-8000-000000000001",
  dosageForm: { id: "20000000-0000-4000-8000-000000000001", name: "Tablet", iconUrl: null },
  isActive: true,
  publicationStatus: "DRAFT",
  publishedAt: null,
  indication: "Fever and mild pain relief.",
  composition: "Paracetamol 500mg",
  package: "Box of 10 strips",
  flavour: null,
  atcClassification: "N02BE01",
  dosages: [
    {
      id: "10000000-0000-0000-0000-000000000001",
      labelTitle: "Adults",
      description: "1 tablet every 6 hours",
    },
    {
      id: "10000000-0000-0000-0000-000000000002",
      labelTitle: "Children",
      description: "Half a tablet every 6 hours",
    },
  ],
  images: [
    {
      id: "30000000-0000-0000-0000-000000000001",
      imageUrl: "https://res.cloudinary.com/demo/image/upload/product-1.png",
      isPrimary: true,
      sortOrder: 0,
      createdAt: "2026-09-30T00:00:00.000Z",
    },
    {
      id: "30000000-0000-0000-0000-000000000002",
      imageUrl: "https://res.cloudinary.com/demo/image/upload/product-2.png",
      isPrimary: false,
      sortOrder: 1,
      createdAt: "2026-09-30T00:00:00.000Z",
    },
  ],
  warnings: [
    {
      id: "1",
      labelTitle: "Pregnancy",
      status: "CONSULT_DOCTOR",
      description: "Consult a doctor before use.",
      sortOrder: 0,
      createdAt: "2026-09-30T00:00:00.000Z",
    },
    {
      id: "2",
      labelTitle: "Lactation",
      status: "NOT_RECOMMENDED",
      description: "Not recommended while breastfeeding.",
      sortOrder: 1,
      createdAt: "2026-09-30T00:00:00.000Z",
    },
  ],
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
    dosageFormId: "20000000-0000-4000-8000-000000000001",
    indication: "",
    composition: " ",
    package: "",
    flavour: "",
    atcClassification: "",
  });

  assert.equal(parsed.name, "Paracetamol");
  assert.equal(parsed.categoryId, "42");
  assert.equal(parsed.dosageFormId, "20000000-0000-4000-8000-000000000001");
  assert.equal(parsed.indication, null);
  assert.equal(parsed.composition, null);
  assert.equal(parsed.package, null);
  assert.equal(parsed.flavour, null);
  assert.equal(parsed.atcClassification, null);
});

test("valuesFromProduct hydrates existing data faithfully", () => {
  const values = valuesFromProduct(product);
  assert.equal(values.name, "Paracetamol 500mg");
  assert.equal(values.categoryId, "42");
  assert.equal(values.dosageFormId, "20000000-0000-4000-8000-000000000001");
  assert.equal(values.isActive, true);
  // Plain text saved before indication became rich text loads as a paragraph.
  assert.equal(values.indication, "<p>Fever and mild pain relief.</p>");
  assert.equal(values.composition, "<ul><li>Paracetamol 500mg</li></ul>");
  assert.equal(values.flavour, null);
});

test("valuesFromProduct defaults missing category/dosage/detail fields", () => {
  const values = valuesFromProduct({
    ...product,
    categoryId: null,
    category: null,
    dosageFormId: null,
    dosageForm: null,
    indication: null,
    composition: null,
    package: null,
    flavour: null,
    atcClassification: null,
  });

  assert.equal(values.categoryId, null);
  assert.equal(values.dosageFormId, null);
  assert.equal(values.indication, null);
  assert.equal(values.atcClassification, null);
});

test("product type defaults to internal and round-trips to every payload", () => {
  assert.equal(defaultProductFormValues.type, "internal");
  assert.deepEqual(productTypeLabels, {
    internal: "Internal",
    external: "External",
  });

  const values = { ...valuesFromProduct(product), type: "external" as const };
  assert.equal(valuesFromProduct({ ...product, type: "external" }).type, "external");
  assert.equal(toCreateProductRequest(values).type, "external");
  assert.equal(toUpdateProductRequest(values).type, "external");
  assert.equal(toPublishProductRequest(values).type, "external");
});

test("create payload maps form values to the DTO contract", () => {
  const payload = toCreateProductRequest({
    ...valuesFromProduct(product),
    indication: "",
    flavour: "",
  });

  assert.equal(payload.name, "Paracetamol 500mg");
  assert.equal(payload.categoryId, "42");
  assert.equal(payload.dosageFormId, "20000000-0000-4000-8000-000000000001");
  assert.equal(payload.indication, undefined);
  assert.equal(payload.flavour, undefined);
});

test("update payload maps form values and drops undefined optional fields", () => {
  const payload = toUpdateProductRequest(valuesFromProduct(product));
  assert.equal(payload.name, "Paracetamol 500mg");
  assert.equal(payload.atcClassification, "N02BE01");
  assert.equal("expectedUpdatedAt" in payload, false);
});

test("create payload defaults to draft and supports publish intent", () => {
  const draft = toCreateProductRequest(valuesFromProduct(product));
  assert.equal(draft.publicationStatus, "DRAFT");

  const published = toCreateProductRequest(
    valuesFromProduct(product),
    "PUBLISHED",
  );
  assert.equal(published.publicationStatus, "PUBLISHED");
});

test("publish payload requires a primary image and complete details", () => {
  const values = valuesFromProduct(product);
  const payload = toPublishProductRequest(values, {
    expectedUpdatedAt: "2026-09-30T01:00:00.000Z",
  });

  assert.equal(payload.name, "Paracetamol 500mg");
  assert.equal(payload.dosageFormId, "20000000-0000-4000-8000-000000000001");
  // Rich text is sent URL-encoded, like news and premium content.
  assert.equal(
    decodeURIComponent(payload.indication),
    "<p>Fever and mild pain relief.</p>",
  );
  assert.equal(payload.atcClassification, "N02BE01");
  assert.equal(payload.expectedUpdatedAt, "2026-09-30T01:00:00.000Z");
  assert.equal(payload.dosages?.length, 2);
  assert.equal(payload.images?.length, 2);
});

test("publish payload throws when a required publish field is missing", () => {
  const incomplete = {
    ...valuesFromProduct(product),
    categoryId: null,
    dosageFormId: null,
  };
  assert.throws(() => toPublishProductRequest(incomplete));
  assert.ok(
    assessPublishReadiness(incomplete).missing.some((issue) =>
      issue.startsWith("dosageFormId: Dosage Form is required"),
    ),
  );
});

test("assessPublishReadiness reports ready for a complete product", () => {
  const readiness = assessPublishReadiness(valuesFromProduct(product));
  assert.equal(readiness.ready, true);
  assert.deepEqual(readiness.missing, []);
});

test("assessPublishReadiness lists missing requirements without throwing", () => {
  const readiness = assessPublishReadiness(defaultProductFormValues);
  assert.equal(readiness.ready, false);
  assert.ok(readiness.missing.length > 0);
  assert.ok(
    readiness.missing.some((item) => item.includes("name")),
    "missing items reference the name field",
  );
});

test("default form state seeds two empty dosage and four empty warning cards", () => {
  const values = valuesFromProduct();
  assert.equal(values.dosages.length, INITIAL_DOSAGE_CARDS);
  assert.equal(values.warnings.length, INITIAL_WARNING_CARDS);

  for (const dosage of values.dosages) {
    assert.equal(dosage.labelTitle, null);
    assert.equal(dosage.description, null);
  }
  for (const warning of values.warnings) {
    assert.equal(warning.labelTitle, null);
    assert.equal(warning.status, null);
    assert.equal(warning.description, null);
  }
});

test("empty dosage and warning cards get unique stable keys", () => {
  const a = emptyDosageCard();
  const b = emptyDosageCard();
  const c = emptyWarningCard();
  const d = emptyWarningCard();
  assert.notEqual(a.key, b.key);
  assert.notEqual(c.key, d.key);
});

test("valuesFromProduct round-trips dosages and warnings preserving order", () => {
  const values = valuesFromProduct(product);
  assert.equal(values.dosages.length, 2);
  assert.equal(values.dosages[0].labelTitle, "Adults");
  assert.equal(values.dosages[1].labelTitle, "Children");
  assert.equal(values.dosages[0].id, "10000000-0000-0000-0000-000000000001");

  assert.equal(values.warnings.length, 2);
  assert.equal(values.warnings[0].labelTitle, "Pregnancy");
  assert.equal(values.warnings[0].status, "CONSULT_DOCTOR");
  assert.equal(values.warnings[1].status, "NOT_RECOMMENDED");
  assert.equal(values.warnings[0].id, "1");
});

test("valuesFromProduct round-trips uploaded product images", () => {
  const values = valuesFromProduct(product);
  assert.equal(values.images.length, 2);
  assert.equal(
    values.images[0].imageUrl,
    "https://res.cloudinary.com/demo/image/upload/product-1.png",
  );
  assert.equal(values.images[0].isPrimary, true);
  assert.equal(values.images[1].sortOrder, 1);
});

test("create payload maps dosage and warning cards to DTO contract", () => {
  const payload = toCreateProductRequest(valuesFromProduct(product));
  assert.equal(payload.dosages?.length, 2);
  assert.equal(payload.dosages?.[0].labelTitle, "Adults");
  assert.equal(payload.dosages?.[0].id, "10000000-0000-0000-0000-000000000001");

  assert.equal(payload.warnings?.length, 2);
  assert.equal(payload.warnings?.[0].labelTitle, "Pregnancy");
  assert.equal(payload.warnings?.[0].status, "CONSULT_DOCTOR");
  assert.equal(payload.warnings?.[1].status, "NOT_RECOMMENDED");

  assert.equal(payload.images?.length, 2);
  assert.equal(
    payload.images?.[0].imageUrl,
    "https://res.cloudinary.com/demo/image/upload/product-1.png",
  );
  assert.equal(payload.images?.[0].isPrimary, true);
  assert.equal(payload.images?.[1].sortOrder, 1);
});

test("schema rejects dosage, warning, and image arrays over their limits", () => {
  const manyDosages = Array.from({ length: MAX_DOSAGES + 1 }, emptyDosageCard);
  const manyWarnings = Array.from(
    { length: MAX_WARNINGS + 1 },
    emptyWarningCard,
  );
  const manyImages = Array.from({ length: MAX_IMAGES + 1 }, (_, index) =>
    emptyImageCard(`https://example.com/image-${index}.png`, index),
  );

  assert.equal(
    productFormSchema.safeParse({
      ...defaultProductFormValues,
      name: "Test",
      dosages: manyDosages,
    }).success,
    false,
  );

  assert.equal(
    productFormSchema.safeParse({
      ...defaultProductFormValues,
      name: "Test",
      warnings: manyWarnings,
    }).success,
    false,
  );

  assert.equal(
    productFormSchema.safeParse({
      ...defaultProductFormValues,
      name: "Test",
      images: manyImages,
    }).success,
    false,
  );
});

test("dosages allow up to 20 cards and ATC classification up to 200 characters", () => {
  assert.equal(MAX_DOSAGES, 20);
  const base = { ...defaultProductFormValues, name: "Test" };
  assert.equal(
    productFormSchema.safeParse({
      ...base,
      dosages: Array.from({ length: 20 }, emptyDosageCard),
    }).success,
    true,
  );
  assert.equal(
    productFormSchema.safeParse({ ...base, atcClassification: "A".repeat(200) })
      .success,
    true,
  );
  assert.equal(
    productFormSchema.safeParse({ ...base, atcClassification: "A".repeat(201) })
      .success,
    false,
  );
});

test("indication and composition round-trip as URL-encoded rich text", () => {
  const indication = "<p>Relief of <strong>fever</strong> &amp; pain</p>";
  const composition = "<ul><li>Paracetamol 500 mg</li><li>Caffeine 30 mg</li></ul>";
  const stored = {
    ...product,
    indication: encodeURIComponent(indication),
    composition: encodeURIComponent(composition),
  };

  const values = valuesFromProduct(stored);
  assert.equal(values.indication, indication);
  assert.equal(values.composition, composition);

  const payload = toUpdateProductRequest(values);
  assert.equal(payload.indication, encodeURIComponent(indication));
  assert.equal(payload.composition, encodeURIComponent(composition));
});

test("editor non-breaking spaces are stored as ordinary spaces", () => {
  const values = {
    ...valuesFromProduct(product),
    indication: "<p>Relief&nbsp;of&nbsp;fever&nbsp;&amp;&nbsp;pain</p>",
  };
  assert.equal(
    decodeURIComponent(toUpdateProductRequest(values).indication!),
    "<p>Relief of fever &amp; pain</p>",
  );
});

test("a cleared rich text editor counts as empty", () => {
  const values = {
    ...valuesFromProduct(product),
    indication: "<p><br></p>",
    composition: "<p>  </p>",
  };
  const payload = toUpdateProductRequest(values);
  assert.equal(payload.indication, undefined);
  assert.equal(payload.composition, undefined);
  assert.equal(assessPublishReadiness(values).ready, false);
});

test("legacy multi-line text becomes escaped paragraphs or bullets", () => {
  assert.equal(
    richTextFromStored("Line <1>\nLine 2", "paragraphs"),
    "<p>Line &lt;1&gt;</p><p>Line 2</p>",
  );
  assert.equal(
    richTextFromStored("A 5 mg\r\n\nB 10 mg", "bullets"),
    "<ul><li>A 5 mg</li><li>B 10 mg</li></ul>",
  );
  assert.equal(richTextFromStored(null, "bullets"), null);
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
