import { Alert, Card, Input, Skeleton } from "antd";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@repo/ui";
import { useConfirm } from "../../components/confirm";
import { NewsApiHooks, NewsBreakingPlacementApiClient } from "../../hooks/news";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import { breakingPlacementLabelSchema } from "@repo/shared-schema/v1";
import { buildBreakingPlacement, localBreakingTime, resolveBreakingInterval } from "./breakingPlacementTime";

const PAGE_SIZE = 20;

export function BreakingPlacementPanel({ userId }: { userId: string }) {
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  const key = useMemo(() => ["breaking-placement", userId] as const, [userId]);
  const [blocked, setBlocked] = useState(false);
  const placement = useQuery(key, () => NewsBreakingPlacementApiClient.getBreakingPlacement({ timeout: 15000 }), {
    retry: false, refetchOnWindowFocus: true, refetchInterval: 30000, enabled: !blocked,
  });
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [chosen, setChosen] = useState("");
  const [label, setLabel] = useState("Breaking");
  const [zone, setZone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Jakarta");
  const [start, setStart] = useState("");
  const [expiry, setExpiry] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const rows = NewsApiHooks.useListLeadCandidates({
    queries: { page, pageSize: PAGE_SIZE, sortBy: "publishedAt", sortOrder: "desc", ...(q ? { q } : {}) },
  }, { retry: false, keepPreviousData: false, enabled: !blocked });
  const current = placement.data?.data;
  const stories = rows.data?.data ?? [];
  const story = stories.find(row => row.id === chosen);
  const total = rows.data?.meta.total ?? 0;
  const interval = useMemo(() => resolveBreakingInterval(start, expiry, zone.trim()), [start, expiry, zone]);
  const draft = current && story ? buildBreakingPlacement(story.id, label, current.version, interval) : null;
  const disabled = busy || blocked || !placement.isSuccess || placement.isError || placement.isFetching;
  const latest = useRef({ current, story, draft, blocked, candidateUnavailable: rows.isError || rows.isFetching });
  latest.current = { current, story, draft, blocked, candidateUnavailable: rows.isError || rows.isFetching };
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    for (const error of [placement.error, rows.error]) {
      if (!error) continue;
      const status = toDashboardApiError(error).status;
      if (status === 401 || status === 403) setBlocked(true);
    }
  }, [placement.error, rows.error]);

  async function change(clear: boolean) {
    if (lock.current || disabled || !current || (clear ? !current.placement : !draft || rows.isError || rows.isFetching)) return;
    const version = current.version;
    const input = draft;
    const storyTitle = story?.title;
    lock.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      const approved = await confirm({
        intent: "save",
        title: clear ? "Clear breaking news?" : current.placement ? "Replace breaking news?" : "Set breaking news?",
        description: clear ? "Remove this alert without withdrawing the story." :
          `Show “${storyTitle}” from ${input?.startsAt} to ${input?.expiresAt} (UTC). Only the approved live story is visible.`,
        confirmText: clear ? "Clear alert" : current.placement ? "Replace alert" : "Set alert",
      });
      if (approved === null) return;
      // Recheck the exact decision after the dialog; don't mutate if permissions,
      // placement or chosen story changed while the confirmation was open.
      if (!alive.current || latest.current.blocked || latest.current.current?.version !== version || !clear &&
          (!input || latest.current.candidateUnavailable || latest.current.story?.id !== input.newsId ||
           JSON.stringify(latest.current.draft) !== JSON.stringify(input) || Date.parse(input.expiresAt) <= Date.now())) {
        if (alive.current) setFeedback({ type: "error", text: "The selection, placement, or expiry changed. Refresh and review before retrying." });
        return;
      }
      const response = clear
        ? await NewsBreakingPlacementApiClient.clearBreakingPlacement({ expectedVersion: version }, { timeout: 15000 })
        : await NewsBreakingPlacementApiClient.setBreakingPlacement(input!, { timeout: 15000 });
      if (!alive.current) return;
      await queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData(key, response);
      await queryClient.invalidateQueries({ queryKey: key });
      setChosen("");
      setFeedback({ type: "success", text: clear ? "Breaking alert cleared." : "Breaking alert saved." });
    } catch (error) {
      if (!alive.current) return;
      const problem = toDashboardApiError(error);
      if (problem.status === 401 || problem.status === 403) {
        setBlocked(true);
        setFeedback({ type: "error", text: "Publishing access is no longer available. Reload your session before editing." });
      } else if (problem.status === 409) {
        setChosen("");
        setFeedback({ type: "error", text: "The placement or article changed. Review the refreshed state and choose again; no automatic retry." });
        await Promise.all([placement.refetch(), rows.refetch()]);
      } else {
        setFeedback({ type: "error", text: "Unable to save the breaking alert. Refresh the current state before retrying. " + problem.message });
        await placement.refetch();
      }
    } finally {
      lock.current = false;
      if (alive.current) setBusy(false);
    }
  }

  return <section aria-labelledby="breaking-placement-title" className="min-w-0">
    <Card className="!rounded-lg !border-slate-200">
      <h2 id="breaking-placement-title" className="m-0 font-display text-heading-6 !font-bold text-navy-500">Breaking news</h2>
      {placement.isLoading && !blocked ? <div aria-label="Loading breaking alert"><Skeleton active paragraph={{ rows: 1 }} /></div> : null}
      {blocked ? <Alert className="mt-3" type="warning" showIcon message="Publishing access is no longer available. Reload your session." /> :
        placement.isError ? <Alert className="mt-3" type="error" showIcon message="Unable to load the breaking alert"
          action={<Button size="sm" variant="outline" onClick={() => void placement.refetch()}>Retry alert</Button>} /> : null}
      {!blocked && placement.isSuccess && current ? <div className="mt-3 grid gap-3">
        {current.placement ? <div className="grid gap-1 rounded-lg border border-slate-200 p-3" aria-label="Current breaking placement">
          <p className="m-0 break-words text-body-md font-semibold">{current.placement.label} · Article #{current.placement.newsId}</p>
          <p className="m-0 break-words text-caption">Starts: {localBreakingTime(current.placement.startsAt, zone)} ({zone}) · UTC {current.placement.startsAt}</p>
          <p className="m-0 break-words text-caption">Expires: {localBreakingTime(current.placement.expiresAt, zone)} ({zone}) · UTC {current.placement.expiresAt}</p>
        </div> : <p className="m-0 text-body-sm">No breaking alert configured.</p>}
        {feedback ? <Alert role={feedback.type === "error" ? "alert" : "status"} type={feedback.type} showIcon message={feedback.text} /> : null}
        <label className="grid gap-1">
          <span className="text-body-sm font-semibold">Find a breaking story</span>
          <Input.Search aria-label="Find a breaking story" value={search} maxLength={128} disabled={disabled}
            placeholder="Search published title or summary" onChange={event => setSearch(event.target.value)}
            onSearch={value => { setQ(value.trim()); setPage(1); setChosen(""); }} />
        </label>
        {rows.isError ? <Alert type="error" message="Unable to load eligible stories"
          action={<Button size="sm" variant="outline" disabled={disabled} onClick={() => void rows.refetch()}>Retry stories</Button>} /> :
          <label className="grid min-w-0 gap-1">
            <span className="text-body-sm font-semibold">Breaking story</span>
            <select aria-label="Breaking story" className="w-full min-w-0 rounded border border-slate-300 bg-white px-3 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500"
              disabled={disabled || rows.isFetching || !stories.length} value={chosen} onChange={event => setChosen(event.target.value)}>
              <option value="">{rows.isLoading ? "Loading stories…" : stories.length ? "Choose a published story" : "No eligible stories"}</option>
              {stories.map(row => <option value={row.id} key={row.id}>{row.title}</option>)}
            </select>
          </label>}
        <div className="flex flex-wrap items-center gap-2 text-body-sm">
          <Button variant="outline" size="sm" disabled={disabled || page <= 1 || rows.isFetching} onClick={() => { setPage(page - 1); setChosen(""); }}>Previous breaking stories</Button>
          <span role="status">Page {page} of {Math.max(1, Math.ceil(total / PAGE_SIZE))}</span>
          <Button variant="outline" size="sm" disabled={disabled || page * PAGE_SIZE >= total || rows.isFetching} onClick={() => { setPage(page + 1); setChosen(""); }}>Next breaking stories</Button>
        </div>
        <label className="grid gap-1 text-body-sm font-semibold">Alert label
          <Input maxLength={80} aria-label="Alert label" value={label} disabled={disabled} onChange={event => setLabel(event.target.value)} />
        </label>
        {label && !breakingPlacementLabelSchema.safeParse(label).success ? <p className="m-0 text-caption text-red-600">Enter a single-line label up to 80 characters.</p> : null}
        <label className="grid gap-1 text-body-sm font-semibold">Time zone (IANA)
          <Input aria-label="Breaking time zone" value={zone} disabled={disabled} onChange={event => setZone(event.target.value)} />
        </label>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <label className="grid min-w-0 gap-1 text-body-sm font-semibold">Start (local)
            <Input type="datetime-local" aria-label="Breaking start (local)" value={start} disabled={disabled} onChange={event => setStart(event.target.value)} />
          </label>
          <label className="grid min-w-0 gap-1 text-body-sm font-semibold">Expiry (local)
            <Input type="datetime-local" aria-label="Breaking expiry (local)" value={expiry} disabled={disabled} onChange={event => setExpiry(event.target.value)} />
          </label>
        </div>
        {start && expiry && !interval.ok ? <Alert type="warning" message={interval.message} /> : null}
        {draft && story ? <div className="grid gap-1 rounded-lg border border-slate-200 p-3" aria-label="Breaking alert preview">
          <p className="m-0 break-words text-body-md font-semibold">{draft.label}: {story.title}</p>
          <p className="m-0 break-words text-caption">{draft.startsAt} – {draft.expiresAt} (UTC)</p>
        </div> : null}
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" disabled={disabled || !draft || rows.isFetching || rows.isError} loading={busy} onClick={() => void change(false)}>
            {current.placement ? "Replace breaking alert" : "Set breaking alert"}
          </Button>
          {current.placement ? <Button variant="outline" disabled={disabled} onClick={() => void change(true)}>Clear breaking alert</Button> : null}
        </div>
      </div> : null}
    </Card>
  </section>;
}
