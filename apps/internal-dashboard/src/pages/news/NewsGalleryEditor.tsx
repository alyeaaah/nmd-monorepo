import { Alert, Input } from "antd";
import { Button } from "@repo/ui/button";
import { useEffect, useRef, useState } from "react";
import { Controller, useFieldArray, useWatch, type UseFormReturn } from "react-hook-form";
import type { NewsGalleryEntry } from "@repo/shared-schema";
import { safePreviewImageUrl } from "../../components/content/richContentHtml";
import { MediaPicker, type MediaPlacementSelection } from "../../components/media/MediaPicker";
import { galleryValidationIssues, type NewsFormValues } from "./newsFormSchema";

type FocusControl = "up" | "down" | "remove" | "replace" | "heading";
type PendingFocus = { rowId?: string; control?: FocusControl };
type Issue = { path: (string | number)[]; message: string };

function GalleryThumbnail({ photo }: { photo: NewsGalleryEntry }) {
  const url = safePreviewImageUrl(photo.url);
  const [failed,setFailed] = useState(false);
  useEffect(()=>setFailed(false),[url]);
  return url && !failed
    ? <img src={url} alt={photo.altText || "Photo preview"} referrerPolicy="no-referrer"
        loading="lazy" onError={()=>setFailed(true)} className="h-40 w-full rounded-lg bg-slate-100 object-contain" />
    : <p role="status" className="grid h-40 place-items-center rounded-lg bg-slate-100 text-sm text-slate-600">Photo preview unavailable</p>;
}

export function NewsGalleryEditor({
  form, disabled, canPickMedia, showValidation, serverIssues, serverMessage,
}: {
  form: UseFormReturn<NewsFormValues>;
  disabled: boolean;
  canPickMedia: boolean;
  showValidation: boolean;
  serverIssues?: unknown;
  serverMessage?: string;
}) {
  const { control, setValue } = form;
  const { fields, append, move, remove } = useFieldArray({ control, name: "gallery" });
  const entries = useWatch({ control, name: "gallery" }) ?? [];
  const photoStory = useWatch({ control, name: "photoStory" });
  const [pickerTarget, setPickerTarget] = useState<"add" | string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const pendingFocus = useRef<PendingFocus | null>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const issues = galleryValidationIssues(entries, photoStory);
  const apiIssues = Array.isArray(serverIssues)
    ? serverIssues.filter((issue): issue is Issue => Array.isArray(issue?.path) && typeof issue.message === "string" && issue.path[0] === "gallery")
    : [];
  const reportedImage = /Gallery image (\d+)/i.exec(serverMessage ?? "");
  const rowFocus = (rowId: string, name: FocusControl) => {
    const row = sectionRef.current?.querySelector<HTMLElement>(`[data-gallery-row="${CSS.escape(rowId)}"]`);
    const desired = row?.querySelector<HTMLElement>(`[data-gallery-control="${name}"]`);
    const fallback = row?.querySelector<HTMLElement>('[data-gallery-control="heading"]');
    if (desired && !(desired as HTMLButtonElement).disabled) desired.focus();
    else fallback?.focus();
  };
  useEffect(() => {
    if (!pendingFocus.current) return;
    const target = pendingFocus.current;
    pendingFocus.current = null;
    if (target.rowId && target.control) rowFocus(target.rowId, target.control);
    else if (addRef.current && !addRef.current.disabled) addRef.current.focus();
    else sectionRef.current?.querySelector<HTMLElement>('[aria-label="Photo story mode"]')?.focus();
  }, [fields]);

  useEffect(() => {
    // A hydrate/reload or permission revocation must invalidate an open
    // replacement target, not apply it to a different newly loaded row.
    if (pickerTarget && pickerTarget !== "add" && !fields.some(row => row.id === pickerTarget)) setPickerTarget(null);
    if (!canPickMedia || !photoStory) setPickerTarget(null);
  }, [fields, pickerTarget, canPickMedia, photoStory]);

  const closePicker = () => {
    const target = pickerTarget;
    setPickerTarget(null);
    requestAnimationFrame(() => {
      if (target === "add") {
        if (addRef.current && !addRef.current.disabled) addRef.current.focus();
        else sectionRef.current?.querySelector<HTMLElement>('[data-gallery-control="heading"]')?.focus();
      } else if (target) rowFocus(target,"replace");
    });
  };

  const selectImage = ({ asset, altText, credit }: MediaPlacementSelection) => {
    if (disabled || !canPickMedia || !pickerTarget) return;
    const photo: NewsGalleryEntry = { assetId: asset.id, url: asset.url, altText, caption: "", credit: credit ?? "" };
    if (pickerTarget === "add") {
      if (fields.length >= 50) return;
      setValue("photoStory", true, { shouldDirty: true });
      append(photo, { shouldFocus: false });
      setAnnouncement(`Photo ${fields.length + 1} added. Complete its caption and credit.`);
    } else {
      const index = fields.findIndex(row => row.id === pickerTarget);
      if (index < 0) return;
      // A replacement deliberately clears the old image-specific caption;
      // cancelling the picker changes nothing.
      setValue(`gallery.${index}.assetId`,photo.assetId,{shouldDirty:true});
      setValue(`gallery.${index}.url`,photo.url,{shouldDirty:true});
      setValue(`gallery.${index}.altText`,photo.altText,{shouldDirty:true});
      setValue(`gallery.${index}.caption`,photo.caption,{shouldDirty:true});
      setValue(`gallery.${index}.credit`,photo.credit,{shouldDirty:true});
      setAnnouncement(`Photo ${index + 1} replaced. Review its caption and credit.`);
    }
    closePicker();
  };

  const movePhoto = (index: number, target: number, rowId: string, direction: "up" | "down") => {
    if (disabled || target < 0 || target >= fields.length) return;
    pendingFocus.current = { rowId, control: direction === "up" && target === 0 ? "down" :
      direction === "down" && target === fields.length - 1 ? "up" : direction };
    move(index, target);
    setAnnouncement(`Photo moved to position ${target + 1} of ${fields.length}.`);
  };
  const removePhoto = (index: number) => {
    if (disabled) return;
    const next = fields[index + 1] ?? fields[index - 1];
    pendingFocus.current = next ? { rowId: next.id, control: "heading" } : {};
    remove(index);
    setAnnouncement(`Photo ${index + 1} removed from this draft. The source asset is unchanged.`);
  };
  const fieldIssue = (index: number, field: string, touched: boolean) =>
    [...apiIssues, ...((showValidation || touched) ? issues : [])].find(i => i.path[1] === index && i.path[2] === field)?.message;
  const arrayIssue = showValidation && issues.find(i=>i.path.length===1)?.message;
  return <section ref={sectionRef} id="news-gallery-editor" aria-label="Photo story editor" className="col-span-full grid min-w-0 gap-3">
    <Controller control={control} name="photoStory" render={({ field }) => (
      <label className="flex items-start gap-2 font-semibold">
        <input type="checkbox" aria-label="Photo story mode" checked={field.value} ref={field.ref}
          onBlur={field.onBlur} disabled={disabled || fields.length > 0} onChange={event => field.onChange(event.target.checked)} />
        <span>Photo story (ordered gallery)</span>
      </label>
    )} />
    <p className="m-0 text-sm text-slate-600">Use a sequence of existing media assets. Photo stories with a complete gallery may be submitted without article text. Removing a placement never deletes its source asset.</p>
    {photoStory || fields.length > 0 ? <>
      {!canPickMedia && <Alert type="info" message="Your role cannot select new media assets." description="You can still edit, reorder or remove saved placements." />}
      <p role="status" aria-live="polite" className="m-0 text-sm text-slate-600">{announcement}</p>
      {fields.length ? <ol className="m-0 grid min-w-0 list-none gap-3 p-0">
        {fields.map((row, index) => {
          const photo = entries[index] ?? row;
          const assetIssue = apiIssues.find(i=>i.path[1]===index && ["assetId","url","position"].includes(String(i.path[2])))?.message ??
            (Number(reportedImage?.[1]) === index + 1 ? serverMessage : undefined);
          return <li key={row.id} data-gallery-row={row.id} aria-label={`Gallery photo ${index + 1}`} className="grid min-w-0 gap-3 rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
              <h3 tabIndex={-1} data-gallery-control="heading" className="!m-0 !text-base font-semibold">Photo {index + 1} of {fields.length}</h3>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" data-gallery-control="up" aria-label={`Move photo ${index + 1} up`} disabled={disabled || index === 0}
                  onClick={() => movePhoto(index,index-1,row.id,"up")}>Move up</Button>
                <Button variant="outline" data-gallery-control="down" aria-label={`Move photo ${index + 1} down`} disabled={disabled || index === fields.length - 1}
                  onClick={() => movePhoto(index,index+1,row.id,"down")}>Move down</Button>
                <Button variant="outline" data-gallery-control="replace" aria-label={`Replace photo ${index + 1}`} disabled={disabled || !canPickMedia}
                  onClick={() => setPickerTarget(row.id)}>Replace</Button>
                <Button variant="danger" data-gallery-control="remove" aria-label={`Remove photo ${index + 1}`} disabled={disabled} onClick={() => removePhoto(index)}>Remove</Button>
              </div>
            </div>
            <div className="grid min-w-0 gap-3 md:grid-cols-[180px_minmax(0,1fr)]">
              <div className="min-w-0">
                <GalleryThumbnail photo={photo} />
                {!photo.assetId && <p className="text-xs text-slate-600">Legacy image reference. If unavailable, replace it with a registered image before review.</p>}
                {assetIssue && <p role="alert" className="text-sm text-red-700">{assetIssue}</p>}
              </div>
              <div className="grid min-w-0 gap-2">
                {(["altText","caption","credit"] as const).map(name => {
                  const label = name === "altText" ? "Alt text" : name === "caption" ? "Caption" : "Credit";
                  return <Controller key={name} control={control} name={`gallery.${index}.${name}`} render={({ field, fieldState }) => {
                    const error = fieldIssue(index,name,fieldState.isTouched);
                    const errorId = `gallery-${row.id}-${name}-error`;
                    return <label className="grid min-w-0 gap-1">
                      <span>{label} (required)</span>
                      <Input {...field} value={field.value ?? ""} aria-label={`Photo ${index + 1} ${label.toLowerCase()}`}
                        maxLength={name === "caption" ? 600 : 300} disabled={disabled} aria-invalid={Boolean(error)}
                        aria-describedby={error ? errorId : undefined} status={error ? "error" : undefined} />
                      {error && <span role="alert" id={errorId} className="text-sm text-red-700">{error}</span>}
                    </label>;
                  }} />;
                })}
              </div>
            </div>
          </li>;
        })}
      </ol> : <p className="rounded-lg border border-dashed border-slate-300 p-4 text-slate-600">No photos yet. Choose an existing image to start the sequence.</p>}
      {arrayIssue && <p role="alert" className="text-sm text-red-700">{arrayIssue}</p>}
      <Button ref={addRef} variant="outline" disabled={disabled || !canPickMedia || fields.length >= 50} onClick={() => setPickerTarget("add")}>Add photo</Button>
      {fields.length >= 50 && <p role="status">A gallery can contain at most 50 photos.</p>}
      {fields.length > 0 && <p className="m-0 text-xs text-slate-600">Remove all placements before switching to article-only mode.</p>}
    </> : null}
    {pickerTarget && <MediaPicker open={canPickMedia && Boolean(photoStory)} placement="gallery" onCancel={closePicker} onSelect={selectImage} />}
  </section>;
}
