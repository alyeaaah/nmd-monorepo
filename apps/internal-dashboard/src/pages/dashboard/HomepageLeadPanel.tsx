import { Alert, Card, Input, Skeleton } from "antd";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import type { NewsDto } from "@repo/shared-schema/v1";
import { Button } from "@repo/ui";
import { useConfirm } from "../../components/confirm";
import { NewsApiHooks, newsKeys } from "../../hooks/news";
import { toDashboardApiError } from "../../hooks/roles/apiError";

const PAGE_SIZE = 20;

function LeadEditor({ current, available }: { current: NewsDto | null; available: boolean }) {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [searchText, setSearchText] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [chosen, setChosen] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const candidates = NewsApiHooks.useListLeadCandidates({
    queries: { page, pageSize: PAGE_SIZE, sortBy: "publishedAt", sortOrder: "desc", ...(query ? { q: query } : {}) },
  }, { retry: false, keepPreviousData: false });
  const setLead = NewsApiHooks.useSetHomepageLead();
  const clearLead = NewsApiHooks.useClearHomepageLead();
  const rows = candidates.data?.data ?? [];
  const selected = rows.find(row => row.id === chosen);
  const total = candidates.data?.meta.total ?? 0;

  async function changeLead(target: string | null) {
    if (inFlight.current || !available || target === current?.id || (target === null && !current)) return;
    if (target !== null && (!selected || selected.id !== target || candidates.isError || candidates.isLoading)) return;
    inFlight.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      const result = await confirm({
        intent: "save",
        title: target === null ? "Clear homepage lead?" : current ? "Replace homepage lead?" : "Set homepage lead?",
        description: target === null
          ? "The homepage will return to its automatic latest-story selection. This does not withdraw the article."
          : `Show “${selected?.title}” as the homepage lead. This changes placement only; the approved article is unchanged.`,
        confirmText: target === null ? "Clear lead" : current ? "Replace lead" : "Set lead",
      });
      if (result === null) return;
      const response = target === null ? await clearLead.mutateAsync(undefined) : await setLead.mutateAsync({ newsId: target });
      // Update only from the successful server response; never replace optimistically.
      await queryClient.cancelQueries({ queryKey: newsKeys.lead() });
      queryClient.setQueryData(newsKeys.lead(), response);
      await queryClient.invalidateQueries({ queryKey: newsKeys.lead() });
      setChosen("");
      setFeedback({ type: "success", text: target === null ? "Homepage lead cleared." : "Homepage lead updated." });
    } catch (error) {
      const problem = toDashboardApiError(error);
      if (problem.status === 409 && target !== null) {
        setChosen("");
        setFeedback({ type: "error", text: "That story is no longer public. Choose another published story. The current lead was not changed." });
        await candidates.refetch();
      } else {
        setFeedback({ type: "error", text: `Could not update homepage lead. ${problem.message}` });
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const frozen = busy || !available;
  return (
    <div className="mt-5 grid gap-3 border-t border-slate-200 pt-4">
      {feedback ? <Alert role={feedback.type === "error" ? "alert" : "status"} type={feedback.type} showIcon message={feedback.text} /> : null}
      <label className="grid gap-1">
        <span className="text-body-sm font-semibold">Find a published story</span>
        <Input.Search
          aria-label="Find a published story"
          value={searchText}
          maxLength={128}
          disabled={frozen}
          placeholder="Search by published title or summary"
          onChange={event => setSearchText(event.target.value)}
          onSearch={value => { setQuery(value.trim()); setPage(1); setChosen(""); }}
        />
      </label>
      {candidates.isLoading ? <p role="status">Loading published stories…</p>
        : candidates.isError ? <Alert type="error" message="Unable to load published stories" action={
          <Button size="sm" variant="outline" disabled={frozen} onClick={() => void candidates.refetch()}>Retry stories</Button>
        } /> : (
          <>
            <label className="grid min-w-0 gap-1">
              <span className="text-body-sm font-semibold">Published story</span>
              <select
                aria-label="Published story"
                className="w-full min-w-0 rounded border border-slate-300 bg-white px-3 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500"
                value={chosen}
                disabled={frozen || !rows.length}
                onChange={event => setChosen(event.target.value)}
              >
                <option value="">{rows.length ? "Choose a story" : "No eligible stories"}</option>
                {rows.map(row => <option key={row.id} value={row.id} disabled={row.id === current?.id}>{row.title}{row.id === current?.id ? " (current lead)" : ""}</option>)}
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2 text-body-sm">
              <Button variant="outline" size="sm" disabled={frozen || page <= 1} onClick={() => { setPage(page - 1); setChosen(""); }}>Previous stories</Button>
              <span role="status">Page {page} of {Math.max(1, Math.ceil(total / PAGE_SIZE))}</span>
              <Button variant="outline" size="sm" disabled={frozen || page * PAGE_SIZE >= total} onClick={() => { setPage(page + 1); setChosen(""); }}>Next stories</Button>
            </div>
          </>
        )}
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" disabled={frozen || !selected || selected.id === current?.id || candidates.isLoading || candidates.isError} loading={busy} onClick={() => void changeLead(chosen)}>
          {current ? "Replace homepage lead" : "Set homepage lead"}
        </Button>
        {current ? <Button variant="outline" disabled={frozen} onClick={() => void changeLead(null)}>Clear homepage lead</Button> : null}
      </div>
    </div>
  );
}

/** Mounted only for news.view. The editor (and its candidate requests) is
 * mounted only for explicit publishing grants. */
export function HomepageLeadPanel({ canPublish }: { canPublish: boolean }) {
  const lead = NewsApiHooks.useGetHomepageLead(undefined, { retry: false });
  const current = lead.data?.data ?? null;
  return (
    <section aria-labelledby="homepage-lead-heading" className="min-w-0">
      <Card className="!rounded-lg !border-slate-200">
        <h2 id="homepage-lead-heading" className="m-0 font-display text-heading-6 !font-bold text-navy-500">Homepage lead</h2>
        {lead.isLoading ? <div aria-label="Loading homepage lead"><Skeleton active paragraph={{ rows: 1 }} /></div> : null}
        {lead.isError ? <Alert className="mt-3" type="error" message="Unable to load current homepage lead" action={
          <Button variant="outline" size="sm" onClick={() => void lead.refetch()}>Retry lead</Button>
        } /> : null}
        {current ? <p className="mt-3 break-words text-body-lg font-semibold" aria-label="Current homepage lead">{current.title}</p>
          : !lead.isLoading && !lead.isError ? <p className="mt-3 text-body-sm">No curated lead. The latest live story is used automatically.</p> : null}
        {canPublish ? <LeadEditor current={current} available={lead.isSuccess && !lead.isError} /> : null}
      </Card>
    </section>
  );
}
