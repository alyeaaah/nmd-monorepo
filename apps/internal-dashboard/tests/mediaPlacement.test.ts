import assert from "node:assert/strict";
import { test } from "node:test";
import type { EditorialMediaAsset } from "@repo/shared-schema/v1";
import { makeMediaPlacementSelection } from "../src/components/media/mediaPlacement";

const asset: EditorialMediaAsset = {
  id: "00000000-0000-4000-8000-000000000001", provider: "fixture", resourceType: "image",
  publicId: "fixture-image", url: "https://assets.fixture.invalid/image", format: "png", byteSize: 12,
  createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z",
  rights: null, credit: "Default photographer", status: "ACTIVE", verified: true, usageCount: 0,
};

test("one reusable asset produces independent cover, inline, and ordered-gallery placement values", () => {
  const cover = makeMediaPlacementSelection(asset,"cover","Cover description","Cover credit");
  const inline = makeMediaPlacementSelection(asset,"inline","Inline description",asset.credit!);
  const gallery = makeMediaPlacementSelection(asset,"gallery","  Gallery description  ","");
  assert.equal(cover?.altText,"Cover description");
  assert.equal(cover?.credit,"Cover credit");
  assert.equal(inline?.altText,"Inline description");
  assert.equal(inline?.credit,null);
  assert.equal(gallery?.altText,"Gallery description");
  assert.equal(gallery?.credit,null);
  assert.equal(gallery?.asset.id,cover?.asset.id);
  assert.equal(asset.credit,"Default photographer");
});

test("unverified or inactive assets cannot be picked; inline and gallery need placement descriptions", () => {
  assert.equal(makeMediaPlacementSelection({...asset,verified:false},"cover","Description",""),null);
  assert.equal(makeMediaPlacementSelection({...asset,status:"DELETING"},"cover","Description",""),null);
  assert.equal(makeMediaPlacementSelection(asset,"inline"," ",""),null);
  assert.equal(makeMediaPlacementSelection(asset,"gallery","",""),null);
  assert.ok(makeMediaPlacementSelection(asset,"cover","",""));
});
