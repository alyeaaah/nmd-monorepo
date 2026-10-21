import assert from "node:assert/strict";
import { test } from "node:test";
import {
  slugifySpaceName,
  spaceQueryFromSearch,
  updateSpaceSearch,
} from "../src/pages/spaces/spaceHelpers";

test("space slug generation is stable and URL safe", () => {
  assert.equal(
    slugifySpaceName(" Scientific & Therapeutic Discussion "),
    "scientific-therapeutic-discussion",
  );
});

test("space list search parses supported filters", () => {
  const query = spaceQueryFromSearch(
    new URLSearchParams(
      "q=clinical&accessType=invitation-only&status=active&page=2&pageSize=10",
    ),
  );
  assert.deepEqual(query, {
    q: "clinical",
    accessType: "invitation-only",
    status: "active",
    page: 2,
    pageSize: 10,
  });
});

test("space search params can add and remove values", () => {
  const result = updateSpaceSearch(new URLSearchParams("page=3&q=test"), {
    page: "1",
    q: undefined,
    status: "active",
  });
  assert.equal(result.toString(), "page=1&status=active");
});
