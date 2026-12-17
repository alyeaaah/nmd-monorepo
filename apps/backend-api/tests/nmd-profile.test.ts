import assert from "node:assert/strict";
import { test } from "node:test";

process.env.DATABASE_URL ??= "postgresql://test:test@localhost:5432/test";
process.env.JWT_SECRET ??= "nmd-profile-test-secret";
process.env.CLOUDINARY_URL ??= "cloudinary://test:test@test";

const userId = "8b7f9a52-0f4a-4f3b-9b8e-3a1d2c4e5f60";
const now = new Date("2026-10-01T00:00:00Z");

function fixture(verificationStatus: string) {
  return {
    id: userId,
    name: "Ada Obi",
    email: "ada@example.com",
    profile: {
      id: "profile-1",
      userId,
      hasHcpProfile: true,
      professionalTitle: "Doctor",
      specialists: ["Cardiologist"],
      licenseNumber: "LIC-1",
      phone: null,
      institution: "Lagos General",
      country: "Nigeria",
      fullAddress: null,
      verificationStatus,
      submittedAt: now,
      verifiedAt: verificationStatus === "verified" ? now : null,
      rejectedAt: null,
      rejectionReason: null,
      nmdCreatedAt: now,
      nmdUpdatedAt: now,
    },
  };
}

const input = {
  fullName: "Ada Obi-Okafor",
  professionalTitle: "Pharmacists" as const,
  specialists: ["Cardiologist"],
  licenseNumber: "LIC-2",
  phone: "+234 800",
  institution: "Abuja Pharmacy",
  country: "Nigeria",
  fullAddress: null,
};

test("verified NMDs edit their profile without touching email or verification", async (t) => {
  const { prisma } = await import("../src/config/prisma");
  const { nmdProfileService } =
    await import("../src/modules/v1/nmd/profile.service");
  const user = fixture("verified");
  const writes: { user?: any; profile?: any } = {};
  const original = {
    findUnique: prisma.user.findUnique,
    userUpdate: prisma.user.update,
    profileUpdate: prisma.userProfile.update,
    transaction: prisma.$transaction,
  };
  t.after(() => {
    prisma.user.findUnique = original.findUnique;
    prisma.user.update = original.userUpdate;
    prisma.userProfile.update = original.profileUpdate;
    prisma.$transaction = original.transaction;
  });
  prisma.user.findUnique = (async () => user) as any;
  prisma.user.update = ((args: any) => {
    writes.user = args;
    return { ...user, ...args.data };
  }) as any;
  prisma.userProfile.update = ((args: any) => {
    writes.profile = args;
    return { ...user.profile, ...args.data };
  }) as any;
  prisma.$transaction = (async (ops: unknown[]) => ops) as any;

  const result = await nmdProfileService.update(userId, input);

  assert.deepEqual(writes.user.data, { name: "Ada Obi-Okafor" });
  assert.equal("email" in writes.user.data, false);
  assert.equal("verificationStatus" in writes.profile.data, false);
  // Specialists only apply to doctors.
  assert.deepEqual(writes.profile.data.specialists, []);
  assert.equal(result.fullName, "Ada Obi-Okafor");
  assert.equal(result.email, "ada@example.com");
  assert.equal(result.verificationStatus, "verified");
  assert.equal(result.institution, "Abuja Pharmacy");
});

test("unverified NMDs cannot use the verified edit", async (t) => {
  const { prisma } = await import("../src/config/prisma");
  const { nmdProfileService } =
    await import("../src/modules/v1/nmd/profile.service");
  const originalFind = prisma.user.findUnique;
  const originalTransaction = prisma.$transaction;
  let wrote = false;
  t.after(() => {
    prisma.user.findUnique = originalFind;
    prisma.$transaction = originalTransaction;
  });
  prisma.$transaction = (async () => {
    wrote = true;
  }) as any;

  for (const status of ["pending", "rejected"]) {
    prisma.user.findUnique = (async () => fixture(status)) as any;
    await assert.rejects(
      nmdProfileService.update(userId, input),
      /Only verified professional profiles can be edited/,
    );
  }
  assert.equal(wrote, false);
});

test("the update payload never carries an email", async () => {
  const { updateHcpProfileRequestSchema } = await import("@repo/shared-schema");
  const parsed = updateHcpProfileRequestSchema.parse({
    ...input,
    email: "attacker@example.com",
  });
  assert.equal("email" in parsed, false);
  assert.equal(
    updateHcpProfileRequestSchema.safeParse({
      ...input,
      professionalTitle: "Doctor",
      specialists: [],
    }).success,
    false,
  );
});
