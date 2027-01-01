# Server-side AI draft generation

The backend draft generator is a library for the private suggestion flow planned in #99. It defaults to disabled and requires an injected provider, explicit enablement, and a configured model. It does not expose an endpoint. Existing editorial services stay independent.

| Backend variable | Default | Meaning |
| --- | --- | --- |
| `AI_DRAFT_ENABLED` | `false` | Only the literal `true` requests enablement. |
| `AI_DRAFT_MODEL` | Unset | Model identifier chosen by the maintainer. |
| `AI_DRAFT_TIMEOUT_MS` | `10000` | Deadline, from 50 to 30,000 ms. |
| `AI_DRAFT_MAX_INPUT_BYTES` | `24000` | Maximum UTF-8 JSON input, from 256 to 64,000 bytes. |
| `AI_DRAFT_MAX_OUTPUT_BYTES` | `24000` | Maximum UTF-8 JSON output, from 256 to 64,000 bytes. |

Missing or invalid configuration disables generation without affecting manual editing. The adapter passes the brief, selected excerpts, and requested fields to the provider. Treat excerpts as untrusted reference text. Keep instructions separate from excerpts, cap upstream output before buffering, honor the abort signal, and normalize HTTP 429 to the provider's rate limit response. The provider must have no retrieval, database, or publishing tools. Render returned fields as text. A known source ID only confirms the source was selected. An editor must still verify every claim and its support. Empty references are flagged for review.

Log entries are limited to a generated request ID, status, model, validated token counts, and elapsed time. Keep provider payloads, response bodies, errors and credentials out of logs.

## Provider decision and staging check

Before implementing a real provider, have the maintainer approve the provider and model, processing location and subprocessors, retention and training policy for submitted content, and the spend limit and rate limits. Document the approved terms and configuration. Store approved credentials in the backend's staging secret store. Keep the switch off until that review is recorded.

After the provider and private suggestion entry point are available, opt in on isolated staging. Submit one invented brief and an invented excerpt with a known ID. Check that only selected data is sent, reference IDs are validated, logs contain metadata only, and the output remains a suggestion until an explicit staff action. Disable generation and verify ordinary draft create and edit still work. Remove the synthetic fixture and turn the staging switch off again. CI uses deterministic fakes with no provider credentials or paid requests.

## Proposed real adapter (OpenAI Luna — disabled by default)

The REST implementation uses the official [Responses API](https://developers.openai.com/api/reference/resources/responses/methods/create) and [strict structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs) with a schema restricted to the requested fields and source IDs. It requires an explicit provider, approved model, backend-only credential and enable flag; it does not make a network call merely because the application starts. No tool calls, background tasks, response storage, external source fetching, database writes, or publication rights. Set `store:false`, refuse incomplete/refused or unexpected response items, cap both HTTP response buffering and output tokens, and never retry automatically after 429 or timeout. Every suggestion is unverified and missing citations are flagged; the model's source list cannot prove factual accuracy. Human editorial approval remains mandatory. Provider HTTP requests are mocked in CI/local unit tests.

| Variable | Proposed starting value |
| --- | --- |
| `AI_DRAFT_ENABLED` | `false` |
| `AI_DRAFT_PROVIDER` | Unset; `openai` only with explicit approval |
| `AI_DRAFT_MODEL` | Unset; proposed `gpt-6-luna` |
| `AI_DRAFT_OPENAI_API_KEY` | Unset; configure an environment-scoped server secret only after approval |
| `AI_DRAFT_MAX_OUTPUT_TOKENS` | `2048` including reasoning tokens; 4096 hard per-call maximum |

[Provider model/pricing](https://developers.openai.com/api/docs/models/gpt-6-luna) checked 2027-01-01: standard short text pricing $0.10 input / $0.50 output per million tokens. An illustrative 5k input and 2k output request costs approximately $0.0015, excluding other charges; actual token usage and retries vary. Proposed initial provider budget $5/month; this is **not** a hard account cap or an approved spend. The adapter caps individual output; enforce request rate/usage and a fail-closed tenant/team budget before enabling the #99 entry point.

[Data controls](https://developers.openai.com/api/docs/guides/your-data) state inputs are not used to train models by default unless opted in; default abuse monitoring may retain data for up to 30 days subject to exceptions. `store:false` disables ordinary response state storage, not all possible provider retention. The fixed global endpoint is not a residency guarantee. Review [subprocessors](https://openai.com/policies/sub-processor-list/) and data processing location, retention settings, project rate and spend limits before production activation. Send only deliberately selected, non-confidential excerpts; confidential source identities, private reader data, staff review notes and credentials must never be provided. No account, credential, budget, plan purchase or real API invocation was made by this PR. The fake transport tests do not establish live-provider connectivity or editorial quality.

### Verification on current staging (2027-01-01)

Refreshed the original #106 four-file patch onto actual staging `6db4d593` (not the earlier pre-revision baseline), retaining a single PR. Node 24.24.0 and pnpm 9.9.0, frozen install, 40 fresh migrations and preflight, 5/5 workspace type checks, backend 103/103 serial and dashboard 83/83 tests with no skips. Provider transport tests use fake responses exclusively, including off switch, malformed/oversized content, incomplete/refusal, unexpected tool output, unknown citations, 429/HTTP failure and cancellation. The earlier manual-draft mock assumed the old non-versioned service; updated it to prove zero generation transactions and real manual revision editing on a disposable DB. A test mock API misfit was fixed without changing application authorization. No real API traffic, credentials, spend or external content transfer. Disposable DB removed, PostgreSQL stopped.
