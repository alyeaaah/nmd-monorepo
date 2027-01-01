# Private discovery measurement (issue #73)

The repository has no approved live analytics destination or consent/preferences implementation. **Production is no-op and no network requests or browser storage are added.** A locally compiled synthetic test adapter is the only sink: it requires an explicit localhost build flag, a synthetic harness, affirmative test consent, no sign-in hint and no preview/token URL or browser privacy opt-out. Signed-in readers (including staff) are conservatively excluded. Automated synthetic traffic stays only in the test harness; it cannot be mixed into a future real destination.

Before any live measurement, the operator must approve the destination, consent and external automated-traffic exclusion, retention, policy updates and activation separately. Do not infer consent from merely using the site. Do not use the synthetic build flag in deployed environments.

## Event contract

| Event | Meaning | Allowed fields |
| --- | --- | --- |
| search_completed | A genuinely changed query, after debounce and successful committed first-page results | type only |
| search_empty | The completed query returned zero results (subset of search_completed) | type only |
| article_open | An eligible same-tab article referral that reached a successfully rendered live article | type, source (search, section, homepage_lead) |

Nothing else is allowed by the strict shared schema. No health/search terms, URL, referrer, article ID, account/device ID, IP, persistent identifier, timestamps, cookies or fingerprints. No query hashing. Existing navigation values are used only for short-lived in-memory equality checks; they are never sent to the adapter or saved in storage. Search state expires after ten minutes and pending navigations after thirty seconds; a hard reload clears it.

Typing, unchanged input, category navigation, pagination, Back/forward, rerender, bookmarked search, reload, failed API request, prefetch, direct article load, preview and unrelated links emit no new search event. Only the first successful search-result article opening per committed search is counted. Next links preserve normal navigation; modifier/new-tab clicks are not attributed rather than creating cross-tab identifiers. A section card or homepage lead gets its own source only upon the corresponding live page arrival. Failed/abandoned article navigation is not an open. This intentionally conservative measurement is not a complete pageview count.

Zero-result rate = search_empty / search_completed. Search-to-open rate = search-sourced article_open / search_completed. The latter is capped at one open per search. When denominator is zero, report null (not enough data), not 0% or 100%. Count section and homepage lead opens separately. No event identifiers are needed for aggregate rates.

## Verification

Use only a fresh localhost browser and synthetic fixture API. Set NEXT_PUBLIC_DISCOVERY_TEST_ADAPTER=true for the local test build, install a synthetic recorder through the test harness, and explicitly grant test consent. Run navigation-browser-smoke.mjs --verify-discovery-only. The script checks an empty and a successful search, two result opens and reload, pagination/Back, non-consent, staff, preview and outage, source labels, and payload fields. Rebuild with the flag false and run --verify-discovery-disabled to prove even an injected synthetic recorder receives nothing in the ordinary build. The shared contract has direct validation tests; no analytics HTTP endpoint exists.
