import { Alert, Input, Modal, Spin } from "antd";
import { Button } from "@repo/ui/button";
import { flushSync } from "react-dom";
import { useEffect, useMemo, useState } from "react";
import { newsPreviewIdParamSchema, newsPreviewVersionParamSchema, type NewsRevisionPreview } from "@repo/shared-schema";
import { NewsApiClient } from "../../hooks/news";
import { useAuthSession } from "../../hooks/useAuth";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import { RichContent } from "../../components/content/RichContent";
import { safePreviewImageUrl } from "../../components/content/richContentHtml";
import { NewsVideoPreview } from "./NewsVideoPreview";
import { newsReviewLabel } from "./newsReviewSnapshot";

type PreviewState =
  | { key: string; status: "loading" }
  | { key: string; status: "error"; message: string }
  | { key: string; status: "ready"; revision: NewsRevisionPreview };

function PreviewImage({ url, alt, fallback }: { url: string | null; alt: string; fallback: string }) {
  const image = safePreviewImageUrl(url);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [image]);
  return image && !failed ? (
    <img src={image} alt={alt} referrerPolicy="no-referrer" loading="lazy"
      onError={() => setFailed(true)} className="w-full max-h-[420px] object-contain rounded-lg bg-slate-50" />
  ) : <div className="grid min-h-28 place-items-center rounded-lg bg-slate-100 p-4 text-slate-600">{fallback}</div>;
}

function PreviewArticle({ revision }: { revision: NewsRevisionPreview }) {
  return (
    <article aria-label={`Private preview of revision ${revision.version}`} className="mx-auto grid max-w-3xl gap-5 min-w-0 text-slate-800">
      <header className="grid gap-2">
        <p className="m-0 text-sm font-semibold text-brand-500">{revision.category?.name ?? "Uncategorized"}</p>
        <h1 className="m-0 break-words !text-2xl sm:!text-4xl font-display text-navy-500">{revision.title}</h1>
        <p className="m-0 text-sm break-words">{revision.author ?? "Byline not set"} · {newsReviewLabel[revision.reviewState]}</p>
        {revision.topics?.length?<p className="m-0 text-sm break-words">Topics: {revision.topics.map(topic=>topic.name).join(", ")}</p>:null}
        <p className="m-0 text-xs text-slate-600">Saved {new Date(revision.updatedAt).toLocaleString()} · Revision {revision.version}</p>
        {revision.metaDescription ? <p className="m-0 text-base break-words">{revision.metaDescription}</p> : <p className="m-0 text-slate-500">No meta description</p>}
      </header>
      {revision.aiAssistance?.length?<section aria-label="Private AI source context" className="grid gap-3 rounded border border-slate-200 bg-slate-50 p-3">
        <h2 className="m-0 text-heading-6">Private AI source context</h2>
        <p className="m-0 text-body-sm">AI-assisted revision. Sources remain unverified and require human editorial review. This section is staff-only.</p>
        {revision.aiSourceContext?.length?revision.aiSourceContext.map(entry=><div key={entry.generationId} className="grid gap-1">
          <p className="m-0 font-semibold text-body-sm">Accepted in revision {entry.acceptedVersion} · {entry.acceptedFields.join(", ")||"Fields not recorded"}</p>
          {entry.sourceReferences.length?entry.sourceReferences.map((source,index)=><p key={source.id} className="m-0 whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-body-sm">
            Reference {index+1}: {source.excerpt}</p>):<p className="m-0 text-body-sm">No source excerpts saved.</p>}
        </div>):<p className="m-0 text-body-sm">No source excerpts saved.</p>}
      </section>:null}
      {revision.materialCorrection ? <section aria-label="Public correction note preview" className="rounded border border-slate-200 bg-slate-50 p-3">
        <h2 className="m-0 !text-base font-semibold">Public correction note</h2>
        <p className="mb-0 whitespace-pre-wrap break-words">{revision.correctionNote || "No public note yet"}</p>
      </section> : null}
      <figure className="m-0 min-w-0">
        <PreviewImage url={revision.thumbnailUrl} alt={revision.thumbnailAltText?.trim() || revision.title} fallback="No cover image available" />
        {safePreviewImageUrl(revision.thumbnailUrl) && revision.thumbnailCredit?.trim() ? (
          <figcaption className="mt-2 break-words text-sm text-slate-600">Credit: {revision.thumbnailCredit.trim()}</figcaption>
        ) : null}
      </figure>
      {revision.video?<NewsVideoPreview key={revision.newsId+":"+revision.version} video={revision.video}/>:null}
      {revision.content?.trim() ? <RichContent value={revision.content} tone="navy" privatePreview /> :
        <p className="m-0 text-slate-600">No article content in this saved revision.</p>}
      {revision.gallery.length > 0 ? <section aria-label="Photo gallery" className="grid gap-3">
        <h2 className="m-0 !text-lg font-semibold">Photo gallery</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {revision.gallery.map((photo, index) => <figure key={index} className="m-0 min-w-0 rounded-lg border border-slate-200 p-3">
            <PreviewImage url={photo.url} alt={photo.altText} fallback="Gallery image unavailable" />
            <figcaption className="mt-2 break-words text-sm">{photo.caption} · {photo.credit}</figcaption>
          </figure>)}
        </div>
      </section> : null}
    </article>
  );
}

/** This modal owns ephemeral preview data only. No React Query/public cache,
 * local/session storage, public route, analytics event or shared draft URL. */
export function NewsRevisionPreview({ id, version, onSelectVersion, onClose }: {
  id: string; version: string; onSelectVersion: (version: string) => void; onClose: () => void;
}) {
  const { status, user, can } = useAuthSession();
  const authorized = status === "authenticated" && Boolean(user) && can("news.view");
  const valid = newsPreviewIdParamSchema.safeParse(id).success && newsPreviewVersionParamSchema.safeParse(version).success;
  const key = useMemo(() => `${user?.id ?? ""}:${id}:${version}`, [user?.id, id, version]);
  const [state, setState] = useState<PreviewState | null>(null);
  const [retry, setRetry] = useState(0);
  const [entry, setEntry] = useState(version);

  useEffect(() => {
    setState(null);
    if (!authorized || !valid) return;
    let active = true;
    let controller: AbortController | null = null;
    const invalidate = () => {
      controller?.abort();
      controller = null;
      setState(null);
    };
    const load = (preserveVisible = false) => {
      controller?.abort();
      const current = new AbortController();
      controller = current;
      if (!preserveVisible) setState({ key, status: "loading" });
      void NewsApiClient.previewNewsRevision({ params: { id, version }, signal: current.signal, timeout: 15000 })
        .then(({ data }) => {
          if (!active || current.signal.aborted) return;
          if (data.newsId !== id || String(data.version) !== version) {
            setState({ key, status: "error", message: "Preview response did not match the requested revision." });
            return;
          }
          setState({ key, status: "ready", revision: data });
        })
        .catch(error => {
          if (!active || current.signal.aborted) return;
          setState({ key, status: "error", message: toDashboardApiError(error).message });
        });
    };
    const onFocus = () => { if (!document.hidden) load(); };
    // Clear private article content before browser history snapshots, and
    // require a fresh authenticated request when a page is restored.
    const onPageHide = () => flushSync(invalidate);
    const onPageShow = (event: PageTransitionEvent) => { if (event.persisted) load(); };
    const onVisibility = () => { if (document.hidden) invalidate(); else load(); };
    load();
    window.addEventListener("focus", onFocus);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    document.addEventListener("visibilitychange", onVisibility);
    const timer = window.setInterval(() => { if (!document.hidden) load(true); }, 30000);
    return () => {
      active = false;
      controller?.abort();
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onPageShow);
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearInterval(timer);
    };
  }, [authorized, valid, key, id, version, retry]);

  useEffect(() => { if (!authorized && status !== "loading") onClose(); }, [authorized, status, onClose]);
  const current = authorized && state?.key === key ? state : null;
  const validEntry = newsPreviewVersionParamSchema.safeParse(entry).success;

  return (
    <Modal open={authorized} title="Private revision preview" width={860} centered
      styles={{ body: { maxHeight: "calc(100dvh - 155px)", overflowY: "auto" } }}
      onCancel={onClose} destroyOnHidden keyboard
      footer={<Button variant="outline" onClick={onClose}>Return to editor</Button>}>
      <div className="grid gap-4">
        <Alert type="info" showIcon message="Private · Saved revision only"
          description="Unsaved editor changes are not included. Links are disabled. This preview does not publish, index, or count as a reader visit." />
        <form className="flex flex-wrap items-end gap-2" onSubmit={event => { event.preventDefault(); if (validEntry) onSelectVersion(entry); }}>
          <label className="grid gap-1 min-w-0">
            <span className="font-semibold">Revision number</span>
            <Input aria-label="Revision number" inputMode="numeric" value={entry}
              maxLength={10} onChange={event => setEntry(event.target.value)} aria-invalid={!validEntry} />
          </label>
          <Button type="submit" variant="outline" disabled={!validEntry || entry === version}>Load revision</Button>
        </form>
        {!valid ? <Alert type="warning" showIcon message="Enter a valid positive revision number." /> :
          current?.status === "error" ? <Alert type="error" showIcon message={current.message}
            action={<Button variant="outline" size="sm" onClick={() => setRetry(value => value + 1)}>Retry preview</Button>} /> :
          current?.status === "ready" ? <PreviewArticle key={key} revision={current.revision} /> :
          <div role="status" aria-label="Loading private revision preview" className="grid min-h-28 place-items-center"><Spin size="large" /></div>}
      </div>
    </Modal>
  );
}
