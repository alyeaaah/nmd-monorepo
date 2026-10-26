import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { env } from "../src/config/env";
import { verifyCaptcha } from "../src/lib/captcha";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function mockSiteverify(body: unknown, status = 200) {
  globalThis.fetch = (async () =>
    new Response(JSON.stringify(body), { status })) as typeof fetch;
}

test("captcha verification", async (t) => {
  Object.assign(env, { CAPTCHA_ENABLED: true, CAPTCHA_SECRET_KEY: "secret", CAPTCHA_MIN_SCORE: 0.5 });

  await t.test("accepts a successful token for the expected action", async () => {
    mockSiteverify({ success: true, action: "safety_submit", score: 0.9 });
    assert.equal(await verifyCaptcha("t", "safety_submit"), true);
  });
  await t.test("rejects wrong action, low score and failures", async () => {
    mockSiteverify({ success: true, action: "contact_submit", score: 0.9 });
    assert.equal(await verifyCaptcha("t", "safety_submit"), false);
    mockSiteverify({ success: true, action: "safety_submit", score: 0.1 });
    assert.equal(await verifyCaptcha("t", "safety_submit"), false);
    mockSiteverify({ success: false, "error-codes": ["invalid-input-secret"] });
    assert.equal(await verifyCaptcha("t", "safety_submit"), false);
    mockSiteverify({}, 500);
    assert.equal(await verifyCaptcha("t", "safety_submit"), false);
  });
  await t.test("fails closed when Google is unreachable", async () => {
    globalThis.fetch = (async () => {
      throw new Error("ECONNRESET");
    }) as typeof fetch;
    assert.equal(await verifyCaptcha("t", "safety_submit"), false);
  });
  await t.test("passes everything when disabled", async () => {
    Object.assign(env, { CAPTCHA_ENABLED: false });
    assert.equal(await verifyCaptcha("t", "safety_submit"), true);
  });
});
