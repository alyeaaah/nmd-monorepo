import { Button } from "@repo/ui/button";
import type { NewsReleaseSchedule, NewsScheduledRelease, NewsDto } from "@repo/shared-schema/v1";
import { Alert, Input, Tag } from "antd";
import { useEffect, useMemo, useRef, useState } from "react";
import { ConfirmModal } from "../../components/confirm/ConfirmModal";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import { resolveLocalSchedule, schedulePreview } from "./scheduleTime";

export type ScheduleAction =
  | { kind: "schedule"; newsId: string; version: number; schedule: NewsReleaseSchedule; aiEvidenceReviewed?: true }
  | { kind: "cancel"; newsId: string; version: number; scheduleId: string };

export type ScheduleStatus = { state: "loading" | "error" } | { state: "ready"; job: NewsScheduledRelease | null };
type Props = {
  news: NewsDto;
  canSchedule: boolean;
  canCancel: boolean;
  busy: boolean;
  aiEvidenceReviewed: boolean;
  status: ScheduleStatus;
  onAction: (action: ScheduleAction) => Promise<void>;
  onRefresh: (manual?: boolean) => Promise<void>;
};

function localRelease(job: NewsScheduledRelease) {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium", timeStyle: "short", timeZone: job.sourceTimeZone,
  }).format(new Date(job.scheduledFor)) + " (" + job.sourceTimeZone + ")";
}

const statusText = {
  PENDING: "Pending release",
  CANCELLED: "Cancelled",
  FAILED: "Release failed",
  COMPLETED: "Released",
};

export function NewsSchedulePanel({ news, canSchedule, canCancel, busy, aiEvidenceReviewed, status, onAction, onRefresh }: Props) {
  const [local, setLocal] = useState("");
  const [zone, setZone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
  const [target, setTarget] = useState<ScheduleAction | null>(null);
  const [notice, setNotice] = useState("");
  const [blocked, setBlocked] = useState(false);
  const [working, setWorking] = useState(false);
  const lock = useRef(false);
  const candidate = useMemo(() => local ? resolveLocalSchedule(local, zone.trim()) : null, [local, zone]);
  const job = status.state === "ready" ? status.job : null;
  const exact = (action: ScheduleAction) => action.newsId === news.id && action.version === news.revisionVersion;
  const schedulable = canSchedule && status.state === "ready" && job?.state !== "PENDING" && !blocked;
  const cancellable = canCancel && status.state === "ready" && job?.state === "PENDING" && job.version === news.revisionVersion && !blocked;
  const targetValid = target && exact(target) && (target.kind === "schedule"
    ? schedulable && (!news.aiAssisted || aiEvidenceReviewed) && new Date(target.schedule.scheduledFor).getTime() > Date.now()
    : cancellable && target.scheduleId === job?.id);
  useEffect(() => { if (target && !targetValid && !working) setTarget(null); }, [target, targetValid, working]);
  useEffect(() => {
    setLocal(""); setTarget(null); setNotice(""); setBlocked(false);
  }, [news.id, news.revisionVersion]);
  const disabled = busy || working;
  const requestSchedule = () => {
    const resolved = resolveLocalSchedule(local, zone.trim());
    if (!schedulable || disabled || !news.revisionVersion || resolved.kind !== "unique") return;
    setTarget({ kind: "schedule", newsId: news.id, version: news.revisionVersion,
      schedule: { scheduledFor: resolved.scheduledFor, sourceTimeZone: zone.trim() },
      ...(news.aiAssisted && aiEvidenceReviewed ? { aiEvidenceReviewed: true } : {}) });
  };
  const refresh = async () => {
    if (lock.current) return;
    lock.current = true; setWorking(true);
    try { await onRefresh(true); setBlocked(false); setNotice(""); }
    catch { setNotice("Unable to verify the current revision and release. Reload before attempting another action."); setBlocked(true); }
    finally { lock.current = false; setWorking(false); }
  };
  const confirmAction = async () => {
    if (!target || !targetValid || disabled || lock.current || (target.kind === "schedule" && Date.parse(target.schedule.scheduledFor) <= Date.now())) throw new Error("Review, release state or planned time changed. Reload before proceeding.");
    lock.current = true; setWorking(true); setNotice("");
    try {
      await onAction(target);
      setLocal(""); setTarget(null);
    } catch (error) {
      const reason = toDashboardApiError(error).message;
      setNotice(reason + " Refresh the current revision and schedule before trying again. The action may already have completed.");
      setBlocked(true); setTarget(null);
      // Never repeat a mutation after an ambiguous response. A successful read
      // is necessary before the editor can make another deliberate decision.
      try { await onRefresh(false); setBlocked(false); } catch { /* explicit retry below */ }
    } finally { lock.current = false; setWorking(false); }
  };

  return (
    <div className="grid min-w-0 gap-3 border-t border-slate-200 pt-3" aria-label="Scheduled publication">
      <h3 className="text-body-md font-semibold">Scheduled publication</h3>
      {status.state === "loading" ? <p role="status">Checking release status…</p> : null}
      {status.state === "error" || blocked ? <Alert type="warning" showIcon
        message="Release status could not be verified. Reload before scheduling or cancelling."
        action={<Button type="button" variant="outline" disabled={disabled} onClick={() => void refresh()}>Refresh status</Button>} /> : null}
      {notice ? <Alert type="warning" showIcon message={notice} /> : null}
      {job ? (
        <div className="grid gap-1 rounded-md border border-slate-200 p-3 text-body-sm" aria-live="polite">
          <Tag>{statusText[job.state]} · revision {job.version}</Tag>
          <span>Approving editor: {job.approvingEditor ?? "Former editor"}</span>
          <span>Decision: {job.approvedAt}</span>
          <span>Planned release: {localRelease(job)}</span>
          <span className="break-words">UTC: {job.scheduledFor}</span>
          {job.state === "PENDING" ? <p>The approved version is queued. Editing it invalidates approval; submit the new saved revision for human review.</p> : null}
          {job.state === "CANCELLED" || job.state === "FAILED" ? <p>Save a new draft and obtain a fresh human approval before scheduling again.</p> : null}
          {job.state === "PENDING" && canCancel ? <Button type="button" variant="outline" disabled={!cancellable || disabled}
            onClick={() => setTarget({ kind: "cancel", newsId: news.id, version: job.version, scheduleId: job.id })}>Cancel scheduled release</Button> : null}
        </div>
      ) : status.state === "ready" ? <p className="text-body-sm">No scheduled release.</p> : null}
      {news.reviewState === "SUBMITTED" && canSchedule ? (
        <div className="grid gap-2">
          <p className="text-body-sm">Approve this saved revision for a future release. It does not publish now.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="grid min-w-0 gap-1 text-body-sm">
              Local date and time
              <Input type="datetime-local" aria-label="Local release date and time" value={local}
                onChange={event => setLocal(event.target.value)} disabled={disabled || !schedulable} />
            </label>
            <label className="grid min-w-0 gap-1 text-body-sm">
              IANA time zone
              <Input aria-label="Release time zone" value={zone} onChange={event => setZone(event.target.value)}
                placeholder="Asia/Jakarta" disabled={disabled || !schedulable} />
            </label>
          </div>
          {candidate?.kind === "unique" ? <p role="status" className="break-words text-body-sm">{schedulePreview(candidate)}</p>
            : candidate ? <Alert type="warning" showIcon message={candidate.message} /> : null}
          <Button type="button" disabled={!schedulable || disabled || candidate?.kind !== "unique" || Boolean(news.aiAssisted && !aiEvidenceReviewed)} onClick={requestSchedule}>
            Approve and schedule
          </Button>
        </div>
      ) : null}
      {target ? <ConfirmModal open={Boolean(targetValid) || working}
        intent={target.kind === "schedule" ? "approve" : "default"}
        title={target.kind === "schedule" ? "Approve and schedule this revision?" : "Cancel this scheduled release?"}
        description={target.kind === "schedule"
          ? `Revision ${target.version} · ${target.schedule.scheduledFor} (${target.schedule.sourceTimeZone}). Confirm you reviewed the facts, sources and attribution. The current public version is unchanged until release.`
          : `Revision ${target.version}. Cancellation prevents the pending release. A new saved revision and human review are required to schedule again.`}
        confirmText={target.kind === "schedule" ? "Approve and schedule" : "Cancel release"}
        cancelText="Keep reviewing" initialFocus="cancel" onCancel={() => setTarget(null)}
        onConfirmed={() => setTarget(null)} onConfirm={confirmAction} /> : null}
    </div>
  );
}
