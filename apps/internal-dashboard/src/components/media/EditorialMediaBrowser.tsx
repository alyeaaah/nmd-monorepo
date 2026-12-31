import { Alert, Empty, Input, Select, Space, Spin, Tag } from "antd";
import { Button } from "@repo/ui/button";
import { useState } from "react";
import type { EditorialMediaAsset, EditorialMediaSearch } from "@repo/shared-schema/v1";
import { useEditorialMedia } from "../../hooks/media/editorial";
import { toDashboardApiError } from "../../hooks/roles/apiError";

export function MediaRequestError({ error, retry }: { error: unknown; retry: () => void }) {
  const failure = toDashboardApiError(error);
  return <Alert type="error" showIcon role="alert" message={failure.kind === "forbidden" ? "Media access denied" : "Media request failed"}
    description={<><p>{failure.message}</p><Button variant="outline" onClick={retry}>Retry</Button></>} />;
}

export function MediaAssetSummary({ asset }: { asset: EditorialMediaAsset }) {
  return <div className="grid min-w-0 gap-1 text-sm">
    <img src={asset.url} alt="Media preview" loading="lazy" className="h-36 w-full rounded-lg bg-slate-100 object-contain" />
    <strong className="break-all">{asset.publicId}</strong>
    <div><Tag>{asset.status}</Tag>{asset.verified ? <Tag color="green">Bytes verified</Tag> : <Tag>Unverified</Tag>}</div>
    <span>{asset.format.toUpperCase()} · {Math.ceil(asset.byteSize / 1024)} KB · {asset.usageCount} linked placements</span>
    <span className="break-words">Default credit: {asset.credit || "Not recorded"}</span>
    <span className="whitespace-pre-wrap break-words">Rights: {asset.rights || "Not recorded"}</span>
  </div>;
}

export function EditorialMediaBrowser({ picker = false, onSelect }: {
  picker?: boolean;
  onSelect: (asset: EditorialMediaAsset) => void;
}) {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<EditorialMediaSearch["status"]>("ACTIVE");
  const [pages, setPages] = useState<(string | undefined)[]>([undefined]);
  const result = useEditorialMedia({ q: query || undefined, status: picker ? "ACTIVE" : status, limit: 20, cursor: pages[pages.length - 1] });
  const assets = (result.data?.data ?? []).filter(asset => !picker || (asset.status === "ACTIVE" && asset.verified));
  return <div className="grid gap-4">
    <form className="flex flex-wrap items-end gap-2" onSubmit={e => { e.preventDefault(); setQuery(search.trim()); setPages([undefined]); }}>
      <label className="grid min-w-0 flex-1 gap-1">Search media
        <Input aria-label="Search media" value={search} onChange={event => setSearch(event.target.value)} maxLength={100} />
      </label>
      <Button variant="outline" type="submit">Search</Button>
      {!picker && <label className="grid gap-1">Status
        <Select aria-label="Media status" value={status} onChange={value => { setStatus(value); setPages([undefined]); }}
          options={["ACTIVE", "DELETING", "DELETE_FAILED", "DELETED"].map(value => ({ label: value, value }))} />
      </label>}
    </form>
    {result.isError ? <MediaRequestError error={result.error} retry={() => void result.refetch()} /> :
      result.isFetching ? <p role="status"><Spin size="small" /> Loading media…</p> :
      assets.length === 0 ? <Empty description="No matching media" /> :
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {assets.map(asset => <article key={asset.id} className="grid min-w-0 gap-2 rounded-xl border border-slate-200 p-3">
          <MediaAssetSummary asset={asset} />
          <Button variant="outline" aria-label={`${picker ? "Select image" : "View details"}: ${asset.publicId}`} onClick={() => onSelect(asset)}>{picker ? "Select image" : "View details"}</Button>
        </article>)}
      </div>}
    {!result.isError && !result.isFetching && <Space wrap>
      <Button variant="outline" disabled={pages.length === 1} onClick={() => setPages(previous => previous.slice(0, -1))}>Previous page</Button>
      <span>Page {pages.length}</span>
      <Button variant="outline" disabled={!result.data?.nextCursor} onClick={() => {
        if (result.data?.nextCursor) setPages(previous => [...previous, result.data!.nextCursor!]);
      }}>Next page</Button>
    </Space>}
  </div>;
}
