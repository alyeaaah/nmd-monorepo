import { Button } from "@repo/ui/button";
import { Alert, Card, Input, Progress, Tag, Typography } from "antd";
import { useEffect, useRef, useState } from "react";
import type { ProductDto } from "@repo/shared-schema/v1";
import { useAuthSession } from "../../hooks/useAuth";
import { useProductCategoryOptions } from "../../hooks/products";
import { RichTextEditor } from "../../components/RichTextEditor";
import { uploadProductImage, validateImageFile, toUploadImageError } from "../../hooks/media";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import {
  assessPublishReadiness, MAX_IMAGES, newImageCard, productFormSchema, sameProductForm, valuesFromProduct,
  type ProductFormValues, type ImageCard,
} from "./productFormSchema";

export type ProductSubmitIntent = "draft" | "publish";
type Props = {
  title: string;
  initialProduct?: ProductDto;
  available: boolean;
  fresh?: boolean;
  onCancel: () => void;
  onReload?: () => Promise<ProductDto | undefined>;
  onSubmit: (values: ProductFormValues, intent: ProductSubmitIntent, version: string | null, baseline: ProductFormValues) => Promise<ProductDto>;
};
type Errors = Record<string, string>;
function reorder(images: ImageCard[]) {
  return images.map((image, sortOrder) => ({ ...image, sortOrder }));
}

export function ProductForm({ title, initialProduct, available, fresh = true, onCancel, onReload, onSubmit }: Props) {
  const { can } = useAuthSession();
  const categoryOptions = useProductCategoryOptions();
  const [values, setValues] = useState(() => valuesFromProduct(initialProduct));
  const baseline = useRef(valuesFromProduct(initialProduct));
  const version = useRef(initialProduct?.updatedAt ?? null);
  const productId = useRef(initialProduct?.id ?? null);
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [copyOpen, setCopyOpen] = useState(false);
  const [localProduct, setLocalProduct] = useState(initialProduct);
  const savingRef = useRef(false);
  const uploadRef = useRef(false);
  const availableRef = useRef(available);
  availableRef.current = available;
  const dirty = !sameProductForm(values, baseline.current);
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const formRef = useRef<HTMLFormElement>(null);

  function hydrate(row: ProductDto) {
    const next = valuesFromProduct(row);
    baseline.current = next;
    version.current = row.updatedAt;
    productId.current = row.id;
    setLocalProduct(row);
    setValues(next);
    setFieldErrors({});
    setConflict(false);
    setError(null);
  }
  useEffect(() => {
    if (!initialProduct || !available || !fresh || savingRef.current) return;
    if (productId.current !== initialProduct.id) {
      hydrate(initialProduct);
    } else if (version.current !== initialProduct.updatedAt) {
      if (dirtyRef.current) setConflict(true);
      else hydrate(initialProduct);
    }
  }, [initialProduct, available, fresh]);

  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (!dirtyRef.current && !uploadRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    // BrowserRouter uses programmatic sidebar navigation; capture external
    // links and menu clicks while a dirty product is still suspended.
    const guardNavigation = (event: MouseEvent) => {
      if (!dirtyRef.current && !uploadRef.current) return;
      const target = event.target as HTMLElement | null;
      if (!target || formRef.current?.contains(target)) return;
      if (!target.closest("a[href], [role=menuitem]")) return;
      if (!window.confirm("Leave and discard unsaved product changes?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", guardNavigation, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", guardNavigation, true);
    };
  }, []);

  const categories = categoryOptions.data?.data ?? [];
  const activeCategoryIds = new Set(categories.filter(c => c.status).map(c => c.id));
  const hasCategoryAccess = can("product_categories.view");
  const categoryReady = available && hasCategoryAccess && categoryOptions.isSuccess;
  const ready = assessPublishReadiness(values, activeCategoryIds);
  const isPublished = localProduct?.publicationStatus === "PUBLISHED";
  const isEdit = Boolean(localProduct);
  const canWrite = isEdit ? can("products.update") : can("products.create");
  const disabled = !available || !fresh || !canWrite || saving || uploading || conflict;
  const writeDisabled = disabled || (hasCategoryAccess && categoryOptions.isFetching);
  const currentUnavailable = Boolean(values.categoryId && !activeCategoryIds.has(values.categoryId));
  const canUpload = can("products.update") && values.images.length < MAX_IMAGES && !disabled;

  function change<K extends keyof ProductFormValues>(name: K, value: ProductFormValues[K]) {
    setValues(prev => ({ ...prev, [name]: value }));
    setFieldErrors(prev => ({ ...prev, [name]: "" }));
  }

  async function doUpload(file: File) {
    if (!availableRef.current || !canUpload || uploadRef.current || savingRef.current) return;
    const invalid = validateImageFile(file);
    if (invalid) { setUploadError(invalid.message); return; }
    uploadRef.current = true;
    setUploading(true);setProgress(0);setUploadError(null);
    try {
      const { data } = await uploadProductImage(file, setProgress);
      // Even if OFF arrived after upload admission, keep the finalized image
      // reference in this tab; no product mutation occurs automatically.
      const image = newImageCard(data, values.images.length);
      setValues(prev => ({ ...prev, images: [...prev.images, image] }));
    } catch (err) {
      const apiError = toDashboardApiError(err);
      setUploadError(apiError.kind === "catalogUnavailable" ? apiError.message + " Re-select the file when the catalog is available." : toUploadImageError(err).message);
    } finally {
      uploadRef.current = false;setUploading(false);
    }
  }
  function moveImage(index:number, offset:number) {
    const next = [...values.images];
    const [image] = next.splice(index,1);
    next.splice(index+offset,0,image);
    change("images",reorder(next));
  }
  function removeImage(index:number) {
    const next = reorder(values.images.filter((_,i)=>i !== index));
    // Remove placement only; never delete provider data.
    if (next.length && !next.some(image=>image.isPrimary)) next[0] = { ...next[0], isPrimary:true };
    change("images",next);
  }
  async function submit(intent:ProductSubmitIntent) {
    if (writeDisabled || savingRef.current || uploadRef.current || !availableRef.current) return;
    const parsed = productFormSchema.safeParse(values);
    const errors: Errors = {};
    if (!parsed.success) for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      errors[key] ??= issue.message;
    }
    if (intent==="publish" || (isPublished && values.isActive)) {
      if (!categoryReady) errors.form = "An active category must be verified before publishing or editing an active published product.";
      else if (!ready.ready) errors.form = ready.missing.join(" ");
    }
    if (Object.keys(errors).length) { setFieldErrors(errors); return; }
    if (isEdit && intent==="draft" && !dirty) return;
    savingRef.current = true;
    setSaving(true);setError(null);setFieldErrors({});
    try {
      const row = await onSubmit(parsed.success ? parsed.data : values, intent, version.current, baseline.current);
      hydrate(row);
      setUploadError(null);
    } catch (err) {
      const apiError = toDashboardApiError(err);
      if (apiError.kind === "conflict") setConflict(true);
      if (apiError.kind === "validation" && Array.isArray(apiError.issues)) {
        const fields:Errors={};
        for (const issue of apiError.issues) {
          if (issue && Array.isArray(issue.path) && typeof issue.message === "string") fields[String(issue.path[0] ?? "form")] = issue.message;
        }
        setFieldErrors(fields);
      }
      setError(apiError.message);
    } finally {
      savingRef.current=false;setSaving(false);
    }
  }
  async function reload() {
    if (!availableRef.current || !onReload || savingRef.current || uploadRef.current) return;
    if (dirtyRef.current && !window.confirm("Reload saved product and discard unsaved changes?")) return;
    setSaving(true);
    try {
      const row=await onReload();
      if (!row || !availableRef.current) { setError("Unable to reload an available product. Your changes are retained."); return; }
      hydrate(row);
    } catch {
      setError("Could not reload the product. Your changes are retained.");
    } finally { setSaving(false); }
  }

  const err = (name:string) => fieldErrors[name] ? <p className="mt-1 text-red-700" role="alert" id={name+"-error"}>{fieldErrors[name]}</p> : null;
  return (
    <Card className="max-w-4xl" title={title} extra={isEdit && <Tag color={isPublished ? "green" : "gold"}>{isPublished ? "Published" : "Draft"}</Tag>}>
      <form ref={formRef} className="grid gap-5" onSubmit={event=>{event.preventDefault();void submit("draft");}}>
        {!available && <Alert type="warning" showIcon message="Catalog unavailable" description="The catalog is hidden or unavailable. Your unsaved work is retained in this tab; saving and uploading are paused. Re-enable the catalog to continue. Do not reload or close the tab if you need these edits." />}
        {available && !fresh && isEdit && <Alert type="info" message="Checking the latest saved product before enabling edits." />}
        {conflict && <Alert type="warning" showIcon message="A newer saved version is available" description={<div className="grid gap-3"><p className="m-0">Your unsaved values have been retained. Copy your work or explicitly reload the saved version before making further changes.</p><Button type="button" size="sm" variant="outline" className="w-fit max-w-full" disabled={!available || saving} onClick={()=>void reload()}>Reload saved version</Button></div>} />}
        {error && <Alert showIcon type="error" message={error}/>}
        {fieldErrors.form && <Alert type="warning" message={fieldErrors.form}/>}
        {hasCategoryAccess && categoryOptions.isError && available && <Alert showIcon type="error" message="Unable to load categories" description={<Button type="button" size="sm" onClick={()=>void categoryOptions.refetch()}>Retry</Button>}/>}
        <p className="m-0 text-sm text-slate-600" role="status">{dirty ? "Unsaved changes" : isEdit ? "Saved product" : "New product draft"}</p>
        <fieldset disabled={disabled} className="grid min-w-0 gap-4 border-0 p-0">
          <div>
            <label htmlFor="product-name" className="block font-semibold mb-1">Product name</label>
            <Input id="product-name" aria-invalid={Boolean(fieldErrors.name)} aria-describedby={fieldErrors.name?"name-error":undefined} maxLength={255} value={values.name} onChange={event=>change("name",event.target.value)} disabled={disabled}/>
            {err("name")}
          </div>
          <div>
            <label htmlFor="product-category" className="block font-semibold mb-1">Category</label>
            <select id="product-category" className="w-full rounded border border-slate-300 bg-white px-3 py-2 disabled:bg-slate-100" value={values.categoryId ?? ""} disabled={disabled || !categoryReady} onChange={event=>change("categoryId",event.target.value || null)}>
              <option value="">{categoryReady ? "No category (draft)" : !hasCategoryAccess ? "Category access unavailable" : "Category options unavailable"}</option>
              {currentUnavailable && <option value={values.categoryId!} disabled>Current category unavailable</option>}
              {categories.filter(c=>c.status).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            {err("categoryId")}
          </div>
          <div className="min-w-0">
            <label className="block font-semibold mb-1">Description</label>
            <RichTextEditor ariaLabel="Product description" ariaInvalid={Boolean(fieldErrors.description)} ariaDescribedBy={fieldErrors.description?"description-error":undefined} value={values.description} onChange={value=>change("description",value)} disabled={disabled} imageUploadDisabled generalDescription minHeight={160} placeholder="General product description"/>
            {err("description")}
          </div>
          <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={values.isActive} disabled={disabled} onChange={e=>change("isActive",e.target.checked)}/> Active</label>
          <section aria-label="Product images" className="grid gap-3">
            <Typography.Title level={4} className="!m-0">Images ({values.images.length}/{MAX_IMAGES})</Typography.Title>
            <p className="m-0 text-sm text-slate-600">Upload verified PNG or JPEG images up to 5 MB. Removing a placement does not delete its stored file.</p>
            <label htmlFor="product-upload" className="font-semibold">Upload product image</label>
            <input id="product-upload" type="file" accept="image/png,image/jpeg" className="w-full" disabled={!canUpload || uploading} onChange={event=>{const file=event.target.files?.[0];event.target.value="";if(file) void doUpload(file);}} />
            {!can("products.update") && <p className="text-sm text-slate-600">Product update permission is required to upload images.</p>}
            {uploading && <Progress percent={progress} />}
            {uploadError && <Alert type="error" message={uploadError} showIcon/>}
            {err("images")}
            <ol className="grid gap-3 p-0 m-0 list-none">
              {values.images.map((image,index)=><li key={image.key} className="flex flex-wrap items-center gap-3 rounded border border-slate-200 p-3">
                <img src={image.imageUrl} alt={"Product image "+(index+1)} className="h-16 w-16 rounded object-cover" referrerPolicy="no-referrer"/>
                <div className="min-w-0 flex-1">
                  <p className="m-0 font-semibold">Image {index+1}</p>
                  <label className="flex items-center gap-2"><input type="radio" name="product-primary" checked={image.isPrimary} disabled={disabled} onChange={()=>change("images",values.images.map((item,i)=>({...item,isPrimary:i===index})))}/> Primary image</label>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant="outline" aria-label={"Move image "+(index+1)+" up"} disabled={disabled || index===0} onClick={()=>moveImage(index,-1)}>Up</Button>
                  <Button type="button" size="sm" variant="outline" aria-label={"Move image "+(index+1)+" down"} disabled={disabled || index===values.images.length-1} onClick={()=>moveImage(index,1)}>Down</Button>
                  <Button type="button" size="sm" variant="outline" aria-label={"Remove image "+(index+1)} disabled={disabled} onClick={()=>removeImage(index)}>Remove</Button>
                </div>
              </li>)}
            </ol>
            {!values.images.length && <p className="m-0 text-slate-500">No product images yet.</p>}
          </section>
        </fieldset>
        {!isPublished && <Alert type={ready.ready ? "success":"info"} message={ready.ready ? "Ready to publish after saving." : "Publish requirements"} description={!ready.ready && <ul className="pl-5 m-0">{ready.missing.map(item=><li key={item}>{item}</li>)}</ul>}/>}
        {!isEdit && <p className="text-sm text-slate-600">Save the draft first, then publish from the saved product.</p>}
        {copyOpen && <label className="grid gap-1">Copy unsaved name and description<textarea readOnly value={values.name+"\n\n"+values.description} rows={5} className="border p-2 rounded w-full" onFocus={event=>event.target.select()}/></label>}
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={()=>{if(!dirtyRef.current&&!uploadRef.current||window.confirm("Discard unsaved product changes?")) onCancel();}}>Back to products</Button>
          {dirty && <Button type="button" variant="outline" onClick={()=>setCopyOpen(value=>!value)}>Copy draft text</Button>}
          <Button type="submit" variant="primary" disabled={writeDisabled || (isEdit && !dirty)} loading={saving}>{isPublished?"Save changes":"Save as draft"}</Button>
          {isEdit && !isPublished && <Button type="button" variant="primary" disabled={writeDisabled || !categoryReady || !ready.ready} onClick={()=>void submit("publish")}>Publish product</Button>}
        </div>
      </form>
    </Card>
  );
}
