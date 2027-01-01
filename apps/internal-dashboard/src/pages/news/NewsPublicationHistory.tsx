import { Alert, Spin } from "antd";
import { Button } from "@repo/ui/button";
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import type { NewsHistoryResponse } from "@repo/shared-schema";
import { NewsApiClient } from "../../hooks/news";
import { useAuthSession } from "../../hooks/useAuth";
import { toDashboardApiError } from "../../hooks/roles/apiError";

const labels: Record<NewsHistoryResponse["data"][number]["kind"], string> = {
  SUBMITTED: "Submitted for review",
  RETURNED: "Returned for changes",
  APPROVED: "Approved by human editor",
  CORRECTION: "Correction draft saved",
  WITHDRAWN: "Public revision withdrawn",
  RELEASED: "Revision published",
  REPUBLISHED: "Revision republished",
  AI_GENERATION_REQUESTED: "AI generation requested",
  AI_GENERATED: "AI suggestion generated",
  AI_SUGGESTION_ACCEPTED: "AI suggestion accepted into private draft",
};

/** Staff history stays ephemeral, scoped to identity and this story. No
 * persistent storage or shared public cache. New review state refreshes it. */
export function NewsPublicationHistory({ id, revisionVersion, reviewState, onPreview }: {
  id: string; revisionVersion?: number; reviewState?: string; onPreview: (version: number) => void;
}) {
  const { status, user, can } = useAuthSession();
  const authorized = status === "authenticated" && Boolean(user) && can("news.view");
  const scope = `${user?.id ?? ""}:${id}:${revisionVersion ?? ""}:${reviewState ?? ""}`;
  const [page, setPage] = useState<{ scope: string; cursors: (string | undefined)[] }>({ scope, cursors: [undefined] });
  const cursors = page.scope === scope ? page.cursors : [undefined];
  const cursor = cursors[cursors.length - 1];
  const key = `${scope}:${cursor ?? ""}`;
  const [result, setResult] = useState<{ key: string; data?: NewsHistoryResponse; error?: string } | null>(null);
  const [retry, setRetry] = useState(0);
  const current = authorized && result?.key === key ? result : null;

  useEffect(() => {
    setResult(null);
    if (!authorized) return;
    let active = true;
    let controller: AbortController | null = null;
    const clear = () => {
      controller?.abort();
      controller = null;
      setResult(null);
    };
    const load = (preserve = false) => {
      controller?.abort();
      if (document.hidden) return;
      const request = new AbortController();
      controller = request;
      if (!preserve) setResult(null);
      void NewsApiClient.getNewsHistory({ params: { id }, queries: { cursor, limit: 20 }, signal: request.signal, timeout: 15000 })
        .then(data => { if (active && !request.signal.aborted) setResult({ key, data }); })
        .catch(error => {
          if (active && !request.signal.aborted) setResult({ key, error: toDashboardApiError(error).message });
        });
    };
    const visibility = () => { if (document.hidden) clear(); else load(); };
    const show = (event: PageTransitionEvent) => { if (event.persisted) load(); };
    const hide = () => flushSync(clear);
    const focus = () => load(true);
    load();
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", show);
    window.addEventListener("focus", focus);
    const timer = window.setInterval(() => load(true), 30000);
    return () => {
      active = false;
      controller?.abort();
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", show);
      window.removeEventListener("focus", focus);
      window.clearInterval(timer);
    };
  }, [authorized, key, id, cursor, retry]);

  if (!authorized) return null;
  return <section aria-labelledby="news-publication-history-heading" className="grid gap-4 scroll-mt-32 rounded-lg border border-slate-200 bg-white p-4 sm:p-6">
    <div>
      <h2 id="news-publication-history-heading" className="!m-0 !text-xl !leading-tight font-semibold text-navy-500">Publication history</h2>
      <p className="mt-1 text-sm text-slate-600">Private staff audit trail, newest first. Only recorded events appear; earlier actions may be unavailable.</p>
    </div>
    {current?.error ? <Alert type="error" showIcon message={current.error}
      action={<Button variant="outline" onClick={() => setRetry(i => i + 1)}>Retry history</Button>} /> :
      !current?.data ? <div role="status" aria-label="Loading publication history"><Spin /></div> :
      <>
        {current.data.data.length === 0 ? <p role="status" className="text-slate-600">No recorded publication events yet.</p> :
          <ol aria-label="Publication events" className="m-0 grid list-none gap-3 p-0">
            {current.data.data.map(event => <li key={event.id} className="min-w-0 rounded-md border border-slate-200 p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="!m-0 !text-base !leading-snug font-semibold break-words">{event.kind === "APPROVED" && event.actorKind !== "HUMAN_REVIEWER" ? "Approval recorded (actor unavailable)" : labels[event.kind]}</h3>
                  <p className="m-0 text-sm text-slate-600">Revision {event.version} · <time dateTime={event.occurredAt}>{new Date(event.occurredAt).toLocaleString()}</time></p>
                  <p className="m-0 break-words text-sm">
                    {event.aiGenerationId ? (event.kind === "AI_SUGGESTION_ACCEPTED" ? "Accepted by: " : "Requested by: ") : ""}{event.actorName || (event.actorId ? "Former or unavailable staff account" : "Unknown actor")}
                    {event.actorId ? <span className="block break-all text-xs text-slate-500">Account ID: {event.actorId}</span> : null}
                  </p>
                </div>
                <Button id={`news-history-preview-${event.id}`} variant="outline" size="sm" onClick={() => onPreview(event.version)}>{event.aiGenerationId ? (event.kind === "AI_SUGGESTION_ACCEPTED" ? "Preview accepted revision" : "Preview base revision") : "Preview revision"} {event.version}</Button>
              </div>
              {event.aiGenerationId ? <p className="m-0 break-all text-body-sm text-slate-600">Generation ID: {event.aiGenerationId} · Does not approve or publish.</p> : null}
              {event.aiAssistance?.length?<p className="m-0 text-body-sm">AI-assisted revision · {event.aiAssistance.length} accepted generation record(s). {event.kind==="APPROVED"?(event.aiEvidenceReviewed?"Human source review acknowledged.":"Source acknowledgement not recorded."):""}</p>:null}
              {event.feedback ? <div className="mt-2 whitespace-pre-wrap break-words text-sm"><strong>Reviewer feedback:</strong> {event.feedback}</div> : null}
            </li>)}
          </ol>}
        <nav aria-label="Publication history pages" className="flex flex-wrap items-center gap-2">
          <Button variant="outline" disabled={cursors.length <= 1} onClick={() => setPage({ scope, cursors: cursors.slice(0, -1) })}>Newer events</Button>
          <span className="text-sm" role="status">Page {cursors.length}</span>
          <Button variant="outline" disabled={!current.data.nextCursor} onClick={() => {
            const next = current.data?.nextCursor;
            if (next) setPage({ scope, cursors: [...cursors, next] });
          }}>Older events</Button>
          <Button variant="outline" onClick={() => { setPage({ scope, cursors: [undefined] }); setRetry(i => i + 1); }}>Refresh history</Button>
        </nav>
      </>}
  </section>;
}
