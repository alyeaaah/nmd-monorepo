import { Alert } from "antd";
import type { NewsDto } from "@repo/shared-schema";
import { compareReviewSnapshots, reviewSnapshotFields, snapshotFromNews } from "./newsReviewSnapshot";

function FieldValue({ value }: { value: string | null }) {
  return <p className="m-0 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{value ?? "Not set"}</p>;
}

/** Snapshot text is intentionally rendered as text, never as untrusted HTML. */
export function NewsReviewSnapshotPanel({ news }: { news: NewsDto }) {
  const submitted = snapshotFromNews(news);
  if (!submitted) return null;
  const previous = news.liveSnapshot;
  const differences = previous ? compareReviewSnapshots(previous, submitted) : [];
  const fields = reviewSnapshotFields(submitted);
  return (
    <section aria-label="Saved revision snapshot" className="grid min-w-0 gap-3">
      <h3 className="m-0 !text-lg font-semibold text-[#06396b]">
        {news.reviewState === "SUBMITTED" ? "Submitted snapshot" : "Saved snapshot"} · revision {submitted.version}
      </h3>
      <p className="m-0 break-words font-semibold">{submitted.title}</p>
      <p className="m-0 text-sm">Byline: {submitted.author ?? "Not set"}</p>
      {submitted.materialCorrection ? <Alert type="info" showIcon message="Public correction note (proposed)"
        description={<span className="whitespace-pre-wrap break-words">{submitted.correctionNote || "No public note yet"}</span>} /> : null}
      <details className="rounded border border-slate-200 p-3">
        <summary className="cursor-pointer font-semibold">View exact saved fields and content</summary>
        <dl className="mt-3 grid gap-3">
          {fields.map(field => <div key={field.key} className="min-w-0">
            <dt className="font-semibold">{field.label}</dt>
            <dd className="m-0 rounded bg-slate-50 p-2"><FieldValue value={field.value} /></dd>
          </div>)}
        </dl>
      </details>
      {previous === undefined ? (
        <Alert type="warning" showIcon message="Live comparison unavailable"
          description="Reload the saved revision before approval." />
      ) : previous === null ? (
        <p className="m-0 rounded bg-slate-50 p-3 text-sm">No currently published copy. Approval releases this version immediately.</p>
      ) : (
        <section aria-label="Changes from live revision" className="grid min-w-0 gap-2 rounded border border-slate-200 p-3">
          <h4 className="m-0 !text-base font-semibold">Changes from live revision {previous.version}</h4>
          {differences.length === 0 ? <p className="m-0 text-sm">No editorial field changes.</p> :
            <p className="m-0 text-sm">{differences.length} changed field{differences.length === 1 ? "" : "s"}</p>}
          {differences.map(field => <details key={field.key} className="min-w-0 border-t border-slate-200 pt-2">
            <summary className="cursor-pointer font-semibold">{field.label}</summary>
            <div className="mt-2 grid min-w-0 gap-2 md:grid-cols-2">
              <div className="min-w-0 rounded bg-slate-50 p-2"><p className="font-semibold">Live revision {previous.version}</p><FieldValue value={field.before} /></div>
              <div className="min-w-0 rounded bg-slate-50 p-2"><p className="font-semibold">Saved revision {submitted.version}</p><FieldValue value={field.after} /></div>
            </div>
          </details>)}
        </section>
      )}
      <p className="m-0 text-sm text-slate-600">
        Source material and AI-assistance metadata are not available in the current editorial record. Verify sources and attribution independently; no human or AI authorship is inferred.
      </p>
    </section>
  );
}
