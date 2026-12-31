// Reproduce #74's published synthetic aggregate calculations without DB,
// network, timestamps from readers, or personal data.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const fixture = JSON.parse(
  readFileSync(new URL("./launch-measurement.json", import.meta.url), "utf8"),
);
const sum = (...values) =>
  values.reduce((total, value) => {
    assert.ok(Number.isSafeInteger(value) && value >= 0, "invalid count");
    return total + value;
  }, 0);
const ratio = (numerator, denominator) => {
  assert.ok(numerator <= denominator, "numerator exceeds denominator");
  return denominator === 0 ? null : numerator / denominator;
};

function report(backend, events, observations) {
  const p = backend.publication,
    f = backend.feedback,
    c = p.cacheRefresh,
    a = f.attempts;
  assert.equal(
    p.terminalAttempts,
    sum(p.success, p.validation, p.denied, p.conflict, p.service),
  );
  assert.equal(p.successRate, ratio(p.success, p.terminalAttempts));
  assert.ok(
    sum(c.revalidated, c.failed, c.notConfigured, c.unobserved) <= p.success,
  );
  assert.equal(f.acceptedSubmissions, sum(f.outboxRows, f.missingOutbox));
  assert.equal(
    f.outboxRows,
    sum(
      f.smtpAccepted,
      f.pending,
      f.sending,
      f.failed,
      f.needsReview,
      f.blocked,
    ),
  );
  assert.equal(
    f.unresolvedDeliveries,
    sum(f.pending, f.sending, f.failed, f.needsReview, f.blocked),
  );
  assert.equal(
    a.total,
    sum(a.claimed, a.accepted, a.retryable, a.failed, a.ambiguous),
  );
  assert.equal(
    f.smtpAcceptanceRate,
    ratio(f.smtpAccepted, f.acceptedSubmissions),
  );
  const d = {
    searches: 0,
    empty: 0,
    searchOpens: 0,
    sectionOpens: 0,
    leadOpens: 0,
  };
  for (const e of events) {
    assert.ok(e && typeof e === "object");
    if (e.type === "article_open") {
      assert.deepEqual(Object.keys(e).sort(), ["source", "type"]);
      assert.ok(["search", "section", "homepage_lead"].includes(e.source));
      d[
        {
          search: "searchOpens",
          section: "sectionOpens",
          homepage_lead: "leadOpens",
        }[e.source]
      ]++;
    } else {
      assert.deepEqual(Object.keys(e), ["type"]);
      assert.ok(["search_completed", "search_empty"].includes(e.type));
      d[e.type === "search_completed" ? "searches" : "empty"]++;
    }
  }
  // The fixture is a complete local session, not disjoint production time bins.
  assert.ok(d.searchOpens <= d.searches - d.empty);
  const approvalLabels = new Set([
    "publish",
    "approved edit",
    "missing republish",
    "reject republish",
  ]);
  const recoveryLabels = new Set([
    "missing recovery",
    "reject recovery",
    "timeout recovery",
  ]);
  const normal = [],
    recovery = [],
    lead = [];
  for (const o of observations) {
    assert.deepEqual(Object.keys(o).sort(), [
      "elapsedMs",
      "label",
      "pathCount",
    ]);
    assert.ok(Number.isSafeInteger(o.elapsedMs) && o.elapsedMs >= 0);
    if (approvalLabels.has(o.label)) {
      assert.equal(o.pathCount, 8);
      normal.push(o.elapsedMs);
    } else if (recoveryLabels.has(o.label)) {
      assert.equal(o.pathCount, 8);
      recovery.push(o.elapsedMs);
    } else {
      assert.equal(o.label, "lead");
      assert.equal(o.pathCount, 1);
      lead.push(o.elapsedMs);
    }
  }
  return {
    publication: {
      terminalAttempts: p.terminalAttempts,
      successRate: ratio(p.success, p.terminalAttempts),
      unfinished: p.unfinished,
      cacheRefresh: c,
    },
    feedback: {
      acceptedSubmissions: f.acceptedSubmissions,
      missingOutbox: f.missingOutbox,
      unresolvedDeliveries: f.unresolvedDeliveries,
      terminalFailureRate: ratio(f.failed, f.acceptedSubmissions),
      smtpAcceptanceRate: ratio(f.smtpAccepted, f.acceptedSubmissions),
      transportAttempts: a.total,
    },
    discovery: {
      ...d,
      emptyRate: ratio(d.empty, d.searches),
      searchToOpenRate: ratio(d.searchOpens, d.searches),
    },
    freshness: {
      normalObservedSample: normal.length,
      observedWithin60Seconds: ratio(
        normal.filter((ms) => ms <= 60000).length,
        normal.length,
      ),
      normalObservedMs: normal,
      recoveryMsAfterRestore: recovery,
      leadMs: lead,
      productionSlo: null, // No full production cohort, distributed probes or commit-to-visible events.
    },
  };
}

const actual = report(
  fixture.backend,
  fixture.discoveryEvents,
  fixture.cacheObservations,
);
assert.equal(actual.publication.successRate, 3 / 14);
assert.equal(actual.feedback.smtpAcceptanceRate, 1 / 5);
assert.equal(actual.feedback.unresolvedDeliveries, 3);
assert.equal(actual.feedback.missingOutbox, 1);
assert.equal(actual.feedback.transportAttempts, 4); // retry attempts are not new accepted submissions
assert.equal(actual.discovery.emptyRate, 1 / 2);
assert.equal(actual.discovery.searchToOpenRate, 1 / 2);
assert.equal(actual.freshness.normalObservedSample, 4);
assert.equal(actual.freshness.observedWithin60Seconds, 1);
assert.equal(actual.freshness.recoveryMsAfterRestore.length, 3);
assert.equal(actual.freshness.productionSlo, null);
const absent = report(fixture.emptyBackend, [], []);
for (const value of [
  absent.publication.successRate,
  absent.feedback.smtpAcceptanceRate,
  absent.feedback.terminalFailureRate,
  absent.discovery.emptyRate,
  absent.discovery.searchToOpenRate,
  absent.freshness.observedWithin60Seconds,
])
  assert.equal(value, null);
assert.throws(() =>
  report(
    fixture.backend,
    [{ type: "search_completed", query: "synthetic-invalid-text" }],
    [],
  ),
);
assert.throws(() =>
  report(fixture.backend, [{ type: "article_open", source: "other" }], []),
);
// One extra open in the closed fixture would contradict search correlation.
assert.throws(() =>
  report(
    fixture.backend,
    [...fixture.discoveryEvents, { type: "article_open", source: "search" }],
    [],
  ),
);
console.log(JSON.stringify({ synthetic: actual, noData: absent }, null, 2));
console.log(
  "PASS: coherent counts, rates, no-data, scoped recovery, retry reconciliation and strict discovery fields",
);
