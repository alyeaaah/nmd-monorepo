import { Alert, Input, Modal, Space, Spin } from "antd";
import { Button } from "@repo/ui/button";
import { useState } from "react";
import type { EditorialMediaAsset } from "@repo/shared-schema/v1";
import { EditorialMediaBrowser, MediaAssetSummary, MediaRequestError } from "../../components/media/EditorialMediaBrowser";
import { useEditorialMediaActions, useEditorialMediaDetail, useEditorialMediaUsage } from "../../hooks/media/editorial";
import { useAuthSession } from "../../hooks/useAuth";
import { toDashboardApiError } from "../../hooks/roles/apiError";

function MediaDetails({ id, onClose }: { id: string; onClose: () => void }) {
  const { can } = useAuthSession();
  const permitted = can("news.view") && can("media_assets.view");
  const detail = useEditorialMediaDetail(id, permitted);
  const [pages, setPages] = useState<(string | undefined)[]>([undefined]);
  const usage = useEditorialMediaUsage(id, pages[pages.length - 1], permitted);
  const { update, remove } = useEditorialMediaActions(id);
  const [editing, setEditing] = useState<{ credit: string; rights: string } | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const asset = detail.data;
  const canEdit = permitted && can("media_assets.update") && asset?.status === "ACTIVE";
  const canDelete = permitted && can("media_assets.delete") && !!asset && ["ACTIVE", "DELETE_FAILED"].includes(asset.status) && asset.usageCount === 0;
  return <Modal open title="Media details and usage" onCancel={onClose} footer={<Button variant="outline" onClick={onClose}>Close</Button>} width={760} style={{ top: 24 }} styles={{ body: { maxHeight: "68dvh", overflowY: "auto" } }}>
    {!permitted ? <Alert type="warning" message="Media access denied" /> :
      detail.isError ? <MediaRequestError error={detail.error} retry={() => void detail.refetch()} /> :
      detail.isFetching && !asset ? <p role="status"><Spin size="small" /> Loading details…</p> : asset &&
      <div className="grid gap-4">
        <MediaAssetSummary asset={asset} />
        {actionError && <Alert type="error" role="alert" message={actionError} />}
        {success && <Alert type="success" role="status" message={success} />}
        {canEdit && (editing ? <div className="grid gap-2">
          <label>Default credit<Input aria-label="Default credit" maxLength={300} value={editing.credit} onChange={e => setEditing({ ...editing, credit: e.target.value })} /></label>
          <label>Rights<Input.TextArea aria-label="Rights" maxLength={1000} value={editing.rights} onChange={e => setEditing({ ...editing, rights: e.target.value })} /></label>
          <Space><Button variant="outline" onClick={() => setEditing(null)} disabled={update.isLoading}>Cancel metadata edit</Button>
            <Button variant="primary" loading={update.isLoading} onClick={() => {
              setActionError(null); setSuccess(null);
              void update.mutateAsync({ credit: editing.credit, rights: editing.rights }).then(() => {
                setEditing(null); setSuccess("Media metadata updated. Existing placements are unchanged.");
              }).catch(error => setActionError(toDashboardApiError(error).message));
            }}>Save metadata</Button></Space>
        </div> : <Button variant="outline" onClick={() => setEditing({ credit: asset.credit ?? "", rights: asset.rights ?? "" })}>Edit metadata</Button>)}
        <h3 className="m-0 font-semibold">Article usage</h3>
        <p className="m-0 text-sm">Linked placements include saved versions and historical revisions; unresolved potential matches are marked separately.</p>
        {usage.isError ? <MediaRequestError error={usage.error} retry={() => void usage.refetch()} /> :
          usage.isFetching ? <p role="status"><Spin size="small" /> Loading usage…</p> :
          usage.data?.data.length ? <ul className="grid gap-2 pl-4">
            {usage.data.data.map(item => <li key={item.id} className="break-words">
              <strong>{item.title || "Untitled"}</strong> · Revision {item.version} · {item.placement} {item.ordinal + 1} · {item.reviewState}
              {item.isLive ? " · Live" : ""}{item.storyDeleted ? " · Deleted story" : ""}{!item.resolved ? " · Unresolved potential match" : ""}
            </li>)}</ul> : <p>No recorded usage on this page.</p>}
        <Space wrap><Button variant="outline" disabled={pages.length === 1} onClick={() => setPages(p => p.slice(0,-1))}>Previous usage page</Button>
          <Button variant="outline" disabled={!usage.data?.nextCursor || usage.isFetching} onClick={() => {
            if (usage.data?.nextCursor) setPages(p => [...p, usage.data!.nextCursor!]);
          }}>Next usage page</Button></Space>
        <div className="grid gap-2">
          <Button variant="danger" disabled={!canDelete || detail.isFetching || remove.isLoading} onClick={() => setConfirm(true)}>Delete media</Button>
          <p className="m-0 text-sm">{!can("media_assets.delete") ? "Your role cannot delete media." : asset.usageCount > 0 ?
            "Cannot delete: this image is referenced by saved or historical placements." :
            "The server checks all references, including unresolved and legacy references, before deleting. A zero count does not guarantee deletion."}</p>
        </div>
      </div>}
    <Modal open={confirm} title="Delete this media asset?"
      onCancel={() => { if (!remove.isLoading) setConfirm(false); }}
      footer={<div className="flex justify-end gap-2">
        <Button variant="outline" disabled={remove.isLoading} onClick={() => setConfirm(false)}>Cancel</Button>
        <Button variant="danger" disabled={!canDelete} loading={remove.isLoading} onClick={() => {
          if (!canDelete || remove.isLoading) return;
          setActionError(null); setSuccess(null);
          void remove.mutateAsync().then(() => { setConfirm(false); setSuccess("Media deleted."); }).catch(error => {
            setConfirm(false); setActionError(toDashboardApiError(error).message); setPages([undefined]);
          });
        }}>Delete media</Button>
      </div>}>This removes the stored image if the server confirms that there are no references.</Modal>
  </Modal>;
}

export function MediaLibraryPage() {
  const [selected, setSelected] = useState<EditorialMediaAsset | null>(null);
  return <div className="grid gap-4"><h1 className="text-2xl font-semibold">Media library</h1>
    <p>Search reusable editorial media, check attribution, rights and article usage.</p>
    <EditorialMediaBrowser onSelect={setSelected} />
    {selected && <MediaDetails key={selected.id} id={selected.id} onClose={() => setSelected(null)} />}
  </div>;
}
