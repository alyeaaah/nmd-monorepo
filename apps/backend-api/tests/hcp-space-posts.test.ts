import assert from "node:assert/strict";
import { test } from "node:test";
import { hcpSpacePostQuerySchema, hcpSpaceFeedApi } from "@repo/shared-schema";

test("HCP feed supports bounded pagination, sharing and meaningful sort modes", () => {
  assert.deepEqual(hcpSpacePostQuerySchema.parse({}), {
    page: 1,
    pageSize: 10,
    sort: "latest",
  });
  assert.equal(
    hcpSpacePostQuerySchema.parse({ sort: "trending", page: "2" }).page,
    2,
  );
  for (const query of [
    { page: 0 },
    { pageSize: 31 },
    { postId: "invalid" },
    { sort: "random" },
  ])
    assert.equal(hcpSpacePostQuerySchema.safeParse(query).success, false);
});
test("HCP feed contracts use space-scoped endpoints and do not expose moderation or creation", () => {
  assert.ok(
    hcpSpaceFeedApi.every((endpoint) =>
      endpoint.path.startsWith("/api/v1/hcp/spaces/:id"),
    ),
  );
  assert.deepEqual(
    hcpSpaceFeedApi
      .filter((endpoint) => endpoint.method === "delete")
      .map((endpoint) => endpoint.alias),
    ["unlikeHcpSpacePost"],
  );
  assert.deepEqual(
    hcpSpaceFeedApi
      .filter((endpoint) => endpoint.method === "post")
      .map((endpoint) => endpoint.alias),
    ["createHcpSpacePostComment"],
  );
});
