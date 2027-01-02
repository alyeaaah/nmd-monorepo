import Link from "next/link";
import {
  FileTextOutlined,
  ExclamationCircleOutlined,
  PictureOutlined,
  SearchOutlined,
  VideoCameraOutlined,
  ArrowRightOutlined,
} from "@ant-design/icons";

type StateKind = "empty" | "unavailable" | "missing" | "loading";
type StateIcon = "news" | "search" | "image" | "video";
const icons = {
  news: FileTextOutlined,
  search: SearchOutlined,
  image: PictureOutlined,
  video: VideoCameraOutlined,
};

export function ReaderEmptyState({
  kind = "empty",
  icon = "news",
  title,
  description,
  action,
  compact = false,
  className = "",
}: {
  kind?: StateKind;
  icon?: StateIcon;
  title: string;
  description?: string;
  action?: { href: string; label: string };
  compact?: boolean;
  className?: string;
}) {
  const ActionLink = kind === "unavailable" ? "a" : Link;
  const Icon = kind === "unavailable" ? ExclamationCircleOutlined : icons[icon];
  return (
    <div
      data-reader-state={kind}
      role={kind === "unavailable" ? "alert" : "status"}
      aria-busy={kind === "loading" || undefined}
      className={`grid min-w-0 content-center gap-2 rounded-xl border border-reader-border bg-reader-surface text-reader-text ${compact ? "h-full w-full min-h-0 place-items-center p-2 text-center" : "min-h-44 justify-items-start p-5 text-left"} ${className}`}
    >
      {kind === "loading" ? (
        <div
          aria-hidden="true"
          className="grid w-full max-w-xs gap-3 motion-safe:animate-pulse"
        >
          <div className="h-16 rounded-lg bg-reader-border" />
          <div className="h-3 w-3/4 rounded bg-reader-border" />
          <div className="h-3 w-1/2 rounded bg-reader-border" />
        </div>
      ) : (
        <span
          aria-hidden="true"
          className="grid h-9 w-9 place-items-center rounded-lg bg-reader-background text-reader-muted"
        >
          <Icon className={compact ? "text-heading-7" : "text-heading-6"} />
        </span>
      )}
      <p
        className={`m-0 max-w-full break-words font-semibold ${compact ? "text-caption" : "text-heading-6"}`}
      >
        {title}
      </p>
      {description ? (
        <p
          className={`m-0 max-w-sm break-words text-reader-muted ${compact ? "text-caption" : "text-body-sm"}`}
        >
          {description}
        </p>
      ) : null}
      {action ? (
        // Navigation is a semantic link, not a button performing a page action.
        <ActionLink
          href={action.href}
          className="mt-2 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg text-body-sm font-semibold text-reader-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-reader-focus"
        >
          {action.label} <ArrowRightOutlined aria-hidden="true" />
        </ActionLink>
      ) : null}
    </div>
  );
}
