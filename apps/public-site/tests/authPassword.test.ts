import assert from "node:assert/strict";
import { test } from "node:test";
import {
  loginRequestSchema,
  registerRequestSchema,
} from "@repo/shared-schema/v1/auth";

test("public auth passwords reject numbers-only and letters-only values", () => {
  const baseRegisterInput = {
    email: "doctor@example.com",
    name: "Doctor Example",
  };
  const baseLoginInput = {
    email: "doctor@example.com",
  };

  assert.equal(
    registerRequestSchema.safeParse({
      ...baseRegisterInput,
      password: "12345678",
    }).success,
    false,
  );
  assert.equal(
    registerRequestSchema.safeParse({
      ...baseRegisterInput,
      password: "password",
    }).success,
    false,
  );
  assert.equal(
    registerRequestSchema.safeParse({
      ...baseRegisterInput,
      password: "password1",
    }).success,
    true,
  );

  assert.equal(
    loginRequestSchema.safeParse({
      ...baseLoginInput,
      password: "123456",
    }).success,
    false,
  );
  assert.equal(
    loginRequestSchema.safeParse({
      ...baseLoginInput,
      password: "abcdef",
    }).success,
    false,
  );
  assert.equal(
    loginRequestSchema.safeParse({
      ...baseLoginInput,
      password: "abc123",
    }).success,
    true,
  );
});
