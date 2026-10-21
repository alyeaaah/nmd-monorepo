import assert from "node:assert/strict";
import test from "node:test";
import {
  hcpSpaceListQueryFromSearch,
  updateHcpSpaceSearch,
} from "../src/pages/hcp-spaces/hcpSpaceHelpers";

test("HCP space query parses supported filters and pagination", () => {
  assert.deepEqual(
    hcpSpaceListQueryFromSearch(
      new URLSearchParams(
        "q=clinical&accessType=request-to-join&joinStatus=pending&page=3",
      ),
    ),
    {
      q: "clinical",
      accessType: "request-to-join",
      joinStatus: "pending",
      page: 3,
      pageSize: 9,
    },
  );
});

test("HCP space search updates and removes query values", () => {
  const result = updateHcpSpaceSearch(
    new URLSearchParams("q=old&page=2"),
    { q: "new", page: undefined, joinStatus: "active" },
  );
  assert.equal(result.toString(), "q=new&joinStatus=active");
});
