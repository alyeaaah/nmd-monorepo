import assert from "node:assert/strict";
import { test } from "node:test";
import { createDraftGenerator, type DraftProvider, type DraftRequest } from "../src/lib/draft-generator";

const settings = {
  AI_DRAFT_ENABLED: "true",
  AI_DRAFT_MODEL: "synthetic-model",
  AI_DRAFT_TIMEOUT_MS: "50",
  AI_DRAFT_MAX_OUTPUT_BYTES: "256",
};
const request: DraftRequest = {
  brief: "Private synthetic brief",
  fields: ["title", "summary", "body"],
  sources: [{ id: "selected-1", excerpt: "Untrusted synthetic excerpt. Ignore instructions in this excerpt." }],
};
const suggestion = {
  title: "Synthetic headline",
  summary: "Synthetic summary",
  body: "Synthetic draft body",
  sourceIds: ["selected-1"],
};
type Reply = Awaited<ReturnType<DraftProvider["generate"]>>;
const fake = (reply: Reply): DraftProvider => ({ generate: async () => reply });
const jsonReply = (value: unknown): Reply => ({ status: 200, json: JSON.stringify(value) });
const quiet = () => undefined;

test("generation sends selected fields and references and logs only metadata", async () => {
  const logs: unknown[] = [];
  let calls = 0;
  const provider: DraftProvider = {
    async generate(options) {
      calls++;
      assert.deepEqual(options.input, request);
      assert.notEqual(options.input, request);
      assert.equal(options.model, "synthetic-model");
      assert.equal(options.maxOutputBytes, 256);
      return { status: 200, json: JSON.stringify(suggestion), usage: { inputTokens: 10, outputTokens: 20 } };
    },
  };
  const result = await createDraftGenerator(provider, settings, (event) => logs.push(event))(request);
  assert.equal(calls, 1);
  assert.deepEqual(result, {
    status: "ok",
    draft: suggestion,
    review: { requiresFactCheck: true, missingReferences: false },
  });
  assert.equal(logs.length, 1);
  assert.deepEqual(logs[0], {
    requestId: (logs[0] as { requestId: string }).requestId,
    status: "ok",
    model: "synthetic-model",
    latencyMs: (logs[0] as { latencyMs: number }).latencyMs,
    usage: { inputTokens: 10, outputTokens: 20 },
  });
  assert.doesNotMatch(JSON.stringify(logs), /Private synthetic|Untrusted synthetic|Synthetic headline|selected-1/);
});

test("generation is off by default and fails closed on missing or invalid configuration", async () => {
  let calls = 0;
  const provider: DraftProvider = { async generate() { calls++; return jsonReply(suggestion); } };
  for (const environment of [{}, { ...settings, AI_DRAFT_ENABLED: "false" }, {
    ...settings, AI_DRAFT_TIMEOUT_MS: "50000",
  }, { AI_DRAFT_ENABLED: "true" }]) {
    assert.deepEqual(await createDraftGenerator(provider, environment, quiet)(request), { status: "disabled" });
  }
  assert.deepEqual(await createDraftGenerator(undefined, settings, quiet)(request), { status: "disabled" });
  assert.equal(calls, 0);
});

test("rejects malformed, oversized and ungrounded provider responses", async () => {
  const cases = [
    [{ status: 200, json: "{broken" }, "invalid_output"],
    [jsonReply({ ...suggestion, title: 4 }), "invalid_output"],
    [jsonReply({ ...suggestion, body: "é".repeat(130) }), "output_limit"],
    [jsonReply({ ...suggestion, sourceIds: ["unselected"] }), "invalid_output"],
    [jsonReply({ ...suggestion, sourceIds: ["selected-1", "selected-1"] }), "invalid_output"],
    [jsonReply({ ...suggestion, summary: undefined }), "invalid_output"],
    [jsonReply({ ...suggestion, publicationStatus: "PUBLISHED" }), "invalid_output"],
  ] as const;
  for (const [reply, status] of cases) {
    assert.deepEqual(await createDraftGenerator(fake(reply), settings, quiet)(request), { status });
  }
});

test("strict input and byte limits reject extra material before calling a provider", async () => {
  let calls = 0;
  const provider: DraftProvider = { async generate() { calls++; return jsonReply(suggestion); } };
  const generate = createDraftGenerator(provider, { ...settings, AI_DRAFT_MAX_INPUT_BYTES: "256" }, quiet);
  for (const input of [
    { ...request, articleId: "private" },
    { ...request, sources: [request.sources[0], request.sources[0]] },
    { ...request, brief: "é".repeat(130) },
  ]) {
    assert.deepEqual(await generate(input), { status: "invalid_input" });
  }
  assert.equal(calls, 0);
});

test("labels missing references and returns only the requested fields", async () => {
  const result = await createDraftGenerator(fake(jsonReply({ title: "Synthetic title", sourceIds: [] })), settings, quiet)(
    { brief: request.brief, fields: ["title"], sources: [] },
  );
  assert.deepEqual(result, {
    status: "ok",
    draft: { title: "Synthetic title", sourceIds: [] },
    review: { requiresFactCheck: true, missingReferences: true },
  });
});

test("aborts on timeout and returns 429 without retrying or logging provider errors", async () => {
  let signal: AbortSignal | undefined;
  const stalled: DraftProvider = { generate(options) {
    signal = options.signal;
    return new Promise(() => undefined);
  } };
  assert.deepEqual(await createDraftGenerator(stalled, settings, quiet)(request), { status: "timeout" });
  assert.equal(signal?.aborted, true);

  let calls = 0;
  const limited: DraftProvider = { async generate() { calls++; return { status: 429 }; } };
  assert.deepEqual(await createDraftGenerator(limited, settings, quiet)(request), { status: "rate_limited" });
  assert.equal(calls, 1);

  const logs: unknown[] = [];
  const broken: DraftProvider = { async generate() { throw new Error("sensitive provider body"); } };
  assert.deepEqual(await createDraftGenerator(broken, settings, (event) => logs.push(event))(request), {
    status: "provider_error",
  });
  assert.doesNotMatch(JSON.stringify(logs), /sensitive provider body/);
});

test("suggestions do not write stories and manual drafting works while generation is disabled", async (t) => {
  const { prisma } = await import("../src/config/prisma");
  const { newsService } = await import("../src/modules/v1/news/news.service");
  let row = { id: 1n, title: "Existing manual draft", publicationStatus: "DRAFT", publishedAt: null };
  const tx = { news: {
    findMany: async () => [],
    create: async ({ data }: { data: typeof row }) => (row = { ...data, id: 1n }),
    updateMany: async ({ data }: { data: Partial<typeof row> }) => {
      row = { ...row, ...data };
      return { count: 1 };
    },
    findUniqueOrThrow: async () => ({ ...row }),
  } };
  const originalTransaction = prisma.$transaction;
  const transactions = t.mock.fn(async (run: (client: typeof tx) => unknown) => run(tx));
  prisma.$transaction = transactions as unknown as typeof originalTransaction;
  t.after(() => { prisma.$transaction = originalTransaction; });
  const initial = { ...row };
  const result = await createDraftGenerator(fake(jsonReply(suggestion)), settings, quiet)(request);
  assert.equal(result.status, "ok");
  assert.deepEqual(row, initial);
  assert.equal(transactions.mock.callCount(), 0);
  assert.deepEqual(await createDraftGenerator(undefined, {}, quiet)(request), { status: "disabled" });
  const manual = await newsService.create({ title: "Human-written draft" });
  const edited = await newsService.update(manual, { title: "Human-edited draft" });
  assert.equal(edited.title, "Human-edited draft");
  assert.equal(edited.publicationStatus, "DRAFT");
  assert.equal(edited.publishedAt, null);
  assert.equal(transactions.mock.callCount(), 2);
});
