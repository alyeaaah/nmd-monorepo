import assert from "node:assert/strict";
import { test } from "node:test";
import {
  hasHcpPremiumContentFilters,
  hcpPremiumContentListQueryFromSearch,
} from "../src/pages/premium-contents/hcpPremiumContentListHelpers";

const queryFor = (search: string) =>
  hcpPremiumContentListQueryFromSearch(new URLSearchParams(search));

test("sort and paging alone do not count as filters (empty state copy)", () => {
  assert.equal(hasHcpPremiumContentFilters(queryFor("")), false);
  assert.equal(hasHcpPremiumContentFilters(queryFor("sort=oldest&page=2")), false);
});

test("search, type, therapeutic area and year count as filters", () => {
  for (const search of ["q=aspirin", "type=VIDEO", "therapeuticArea=Cardiology", "year=2026"]) {
    assert.equal(hasHcpPremiumContentFilters(queryFor(search)), true, search);
  }
});
