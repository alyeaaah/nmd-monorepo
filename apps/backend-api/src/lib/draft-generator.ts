import { randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";
import { z } from "zod";

const field = z.enum(["title", "summary", "body"]);
const sourceId = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/);
const requestSchema = z.object({
  brief: z.string().trim().min(1).max(4_000),
  sources: z.array(z.object({
    id: sourceId,
    excerpt: z.string().trim().min(1).max(6_000),
  }).strict()).max(8),
  fields: z.array(field).min(1).max(3),
}).strict();

const draftSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  summary: z.string().trim().min(1).max(500).optional(),
  body: z.string().trim().min(1).max(16_000).optional(),
  sourceIds: z.array(sourceId).max(8),
}).strict();

const usageSchema = z.object({
  inputTokens: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  outputTokens: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
}).strict();

const configSchema = z.object({
  AI_DRAFT_ENABLED: z.literal("true"),
  AI_DRAFT_MODEL: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,79}$/),
  AI_DRAFT_TIMEOUT_MS: z.coerce.number().int().min(50).max(30_000).default(10_000),
  AI_DRAFT_MAX_INPUT_BYTES: z.coerce.number().int().min(256).max(64_000).default(24_000),
  AI_DRAFT_MAX_OUTPUT_BYTES: z.coerce.number().int().min(256).max(64_000).default(24_000),
});

export type DraftRequest = z.infer<typeof requestSchema>;
type Usage = z.infer<typeof usageSchema>;

export interface DraftProvider {
  // Pass excerpts as reference data. Do not attach tools or fetch extra context.
  // Bound the transport response before buffering and abort on signal.
  generate(options: {
    model: string;
    input: DraftRequest;
    maxOutputBytes: number;
    signal: AbortSignal;
  }): Promise<
    | { status: 200; json: string; usage?: Usage }
    | { status: 429 }
  >;
}

type FailureStatus = "disabled" | "invalid_input" | "invalid_output" |
  "output_limit" | "timeout" | "rate_limited" | "provider_error";

type DraftResult =
  | { status: FailureStatus }
  | {
    status: "ok";
    draft: z.infer<typeof draftSchema>;
    review: { requiresFactCheck: true; missingReferences: boolean };
  };

type DraftEvent = {
  requestId: string;
  status: DraftResult["status"];
  model?: string;
  usage?: Usage;
  latencyMs: number;
};

export function createDraftGenerator(
  provider?: DraftProvider,
  environment: NodeJS.ProcessEnv = process.env,
  log: (event: DraftEvent) => void = (event) => console.info(JSON.stringify(event)),
) {
  const config = configSchema.safeParse(environment);

  return async function generateDraft(request: DraftRequest): Promise<DraftResult> {
    const requestId = randomUUID();
    const startedAt = performance.now();
    let usage: Usage | undefined;

    async function run(): Promise<DraftResult> {
      if (!provider || !config.success) return { status: "disabled" };
      const input = requestSchema.safeParse(request);
      if (!input.success) return { status: "invalid_input" };
      const {
        AI_DRAFT_MODEL: model, AI_DRAFT_TIMEOUT_MS: timeoutMs,
        AI_DRAFT_MAX_INPUT_BYTES: maxInputBytes, AI_DRAFT_MAX_OUTPUT_BYTES: maxOutputBytes,
      } = config.data;
      const selectedIds = new Set(input.data.sources.map((source) => source.id));
      const requestedFields = new Set(input.data.fields);
      if (
        selectedIds.size !== input.data.sources.length ||
        requestedFields.size !== input.data.fields.length ||
        Buffer.byteLength(JSON.stringify(input.data)) > maxInputBytes
      ) return { status: "invalid_input" };

      const controller = new AbortController();
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const deadline = new Promise<null>((resolve) => {
          timer = setTimeout(() => {
            resolve(null);
            controller.abort();
          }, timeoutMs);
        });
        const reply = await Promise.race([
          provider.generate({ model, input: input.data, maxOutputBytes, signal: controller.signal }),
          deadline,
        ]);
        if (reply === null) return { status: "timeout" };
        if (reply.status === 429) return { status: "rate_limited" };
        if (reply.status !== 200 || typeof reply.json !== "string") return { status: "invalid_output" };
        const reportedUsage = usageSchema.safeParse(reply.usage);
        usage = reportedUsage.success ? reportedUsage.data : undefined;
        if (Buffer.byteLength(reply.json) > maxOutputBytes) return { status: "output_limit" };

        let json: unknown;
        try {
          json = JSON.parse(reply.json);
        } catch {
          return { status: "invalid_output" };
        }
        const draft = draftSchema.safeParse(json);
        if (
          !draft.success ||
          field.options.some((key) => requestedFields.has(key) !== (draft.data[key] !== undefined)) ||
          new Set(draft.data.sourceIds).size !== draft.data.sourceIds.length ||
          draft.data.sourceIds.some((id) => !selectedIds.has(id))
        ) return { status: "invalid_output" };

        return {
          status: "ok",
          draft: draft.data,
          review: { requiresFactCheck: true, missingReferences: draft.data.sourceIds.length === 0 },
        };
      } catch {
        return { status: "provider_error" };
      } finally {
        clearTimeout(timer);
      }
    }

    const result = await run();
    log({
      requestId,
      status: result.status,
      model: config.success ? config.data.AI_DRAFT_MODEL : undefined,
      usage,
      latencyMs: Math.round(performance.now() - startedAt),
    });
    return result;
  };
}
