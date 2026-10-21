import assert from "node:assert/strict";
import { test } from "node:test";
import {
  decideSpaceMemberSchema,
  hcpSpaceListQuerySchema,
  spaceInputSchema,
  spaceMemberListQuerySchema,
} from "@repo/shared-schema";

const validSpace = {
  name: "Clinical Journals",
  slug: "clinical-journals",
  description: "A clinical discussion space.",
  thumbnailUrl: "https://example.com/space.jpg",
  thumbnailPublicId: "spaces/clinical-journals",
  accessType: "request-to-join",
  status: "active",
};

test("space input accepts supported access types and rejects unsafe slugs", () => {
  assert.equal(spaceInputSchema.safeParse(validSpace).success, true);
  assert.equal(
    spaceInputSchema.safeParse({ ...validSpace, accessType: "invitation-only" })
      .success,
    true,
  );
  assert.equal(
    spaceInputSchema.safeParse({ ...validSpace, slug: "Clinical Journals" })
      .success,
    false,
  );
});

test("space request rejection requires a reason", () => {
  assert.equal(
    decideSpaceMemberSchema.safeParse({ decision: "approve" }).success,
    true,
  );
  assert.equal(
    decideSpaceMemberSchema.safeParse({ decision: "reject" }).success,
    false,
  );
  assert.equal(
    decideSpaceMemberSchema.safeParse({
      decision: "reject",
      reason: "Registration could not be verified",
    }).success,
    true,
  );
});

test("space member list defaults to member view", () => {
  const query = spaceMemberListQuerySchema.parse({});
  assert.deepEqual(query, { status: "member", page: 1, pageSize: 20 });
});

test("HCP space list supports search, filters and pagination", () => {
  assert.deepEqual(
    hcpSpaceListQuerySchema.parse({
      q: " clinical ",
      accessType: "request-to-join",
      joinStatus: "pending",
      page: "2",
      pageSize: "9",
    }),
    {
      q: "clinical",
      accessType: "request-to-join",
      joinStatus: "pending",
      page: 2,
      pageSize: 9,
    },
  );
});
