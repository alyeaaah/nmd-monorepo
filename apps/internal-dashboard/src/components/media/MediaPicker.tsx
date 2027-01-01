import { Alert, Input, Modal } from "antd";
import { Button } from "@repo/ui/button";
import { useState } from "react";
import type { EditorialMediaAsset } from "@repo/shared-schema/v1";
import { useAuthSession } from "../../hooks/useAuth";
import { EditorialMediaBrowser, MediaAssetSummary } from "./EditorialMediaBrowser";

import { makeMediaPlacementSelection, type MediaPlacement, type MediaPlacementSelection } from "./mediaPlacement";
export type { MediaPlacement, MediaPlacementSelection } from "./mediaPlacement";

/** Shared selection dialog. Gallery consumers can persist the returned placement independently. */
export function MediaPicker({ open, placement, onCancel, onSelect }: {
  open: boolean;
  placement: MediaPlacement;
  onCancel: () => void;
  onSelect: (selection: MediaPlacementSelection) => void;
}) {
  const { can } = useAuthSession();
  const permitted = can("news.view") && can("media_assets.view");
  const [asset, setAsset] = useState<EditorialMediaAsset | null>(null);
  const [altText, setAltText] = useState("");
  const [credit, setCredit] = useState("");
  const selection = asset ? makeMediaPlacementSelection(asset, placement, altText, credit) : null;
  const clear = () => { setAsset(null); setAltText(""); setCredit(""); };
  const close = () => { clear(); onCancel(); };
  return <Modal title={`Choose existing ${placement} image`} open={open} destroyOnClose onCancel={close}
    width={760} style={{ top: 24 }} styles={{ body: { maxHeight: "65dvh", overflowY: "auto" } }} footer={<div className="flex flex-wrap justify-end gap-2"><Button variant="outline" onClick={close}>Cancel</Button>{asset && permitted &&
      <Button variant="primary" disabled={!selection} onClick={() => {
        if (!selection) return;
        onSelect(selection); clear();
      }}>Use image</Button>}</div>}>
    {!permitted ? <Alert type="warning" message="Media access denied" /> :
      asset ? <div className="grid gap-3">
        <Button variant="outline" onClick={clear}>Back to results</Button><MediaAssetSummary asset={asset} />
        <label className="grid gap-1">Placement alt text
          <Input autoFocus aria-label="Placement alt text" value={altText} onChange={e => setAltText(e.target.value)} maxLength={300}
            placeholder="Describe the image in this article" />
        </label>
        {placement !== "inline" && <label className="grid gap-1">Placement credit (optional)
          <Input aria-label="Placement credit" value={credit} onChange={e => setCredit(e.target.value)} maxLength={300} />
        </label>}
        <p className="text-sm">The description applies only to this placement, not the reusable asset.</p>
      </div> : <EditorialMediaBrowser picker onSelect={selected => { setAsset(selected); setAltText(""); setCredit(selected.credit ?? ""); }} />}
  </Modal>;
}
