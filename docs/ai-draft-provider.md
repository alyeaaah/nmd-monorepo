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
