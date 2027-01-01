import { NewsVideoFields } from "./NewsVideoFields";
import { NewsTopicPicker } from "./NewsTopicPicker";
import { NewsAuthorPicker } from "./NewsAuthorPicker";
import { Button } from "@repo/ui/button";
import {
  ArrowLeftOutlined,
  DeleteOutlined,
  PictureOutlined,
} from "@ant-design/icons";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Alert,
  Form,
  Input,
  Progress,
  Select,
  Space,
  Tag,
  Typography,
} from "antd";
import { useEffect, useMemo, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import type { NewsCategoryOptionDto, NewsDto, WithdrawNewsRequest, NewsSuggestionData } from "@repo/shared-schema/v1";
import { ConfirmModal } from "../../components/confirm/ConfirmModal";
import { NewsGalleryEditor } from "./NewsGalleryEditor";
import { AiDraftPanel } from "./AiDraftPanel";
import { unrelatedLocalEdits, type AiDraftField } from "./aiDraftState";
import { NewsSchedulePanel, type ScheduleAction, type ScheduleStatus } from "./NewsSchedulePanel";
import { NewsReviewSnapshotPanel } from "./NewsReviewSnapshotPanel";
import { newsReviewLabel } from "./newsReviewSnapshot";
import { MediaPicker } from "../../components/media/MediaPicker";
import { RichTextEditor } from "../../components/RichTextEditor";
import { FileUploadDropzone } from "../../components/upload/FileUploadDropzone";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import {
  toUploadImageError,
  uploadNewsImage,
  validateImageFile,
  type UploadImageError,
} from "../../hooks/media";
import { useAuthSession } from "../../hooks/useAuth";
import { useNewsCategoryOptions } from "../../hooks/news-categories";
import {
  assessPublishReadiness,
  createSlug,
  galleryChanged,
  galleryValidationIssues,
  serializeUnsavedNews,
  newsFormSchema,
  valuesFromNews,
  type NewsFormValues,
} from "./newsFormSchema";

export type NewsSubmitIntent = "draft" | "publish";

export type NewsReviewAction = "submit" | "return" | "approve";

type NewsFormProps = {
  canReview?: boolean;
  onReview?: (action: NewsReviewAction, version: number, reason?: string, aiEvidenceReviewed?: boolean) => Promise<void>;
  scheduleStatus?: ScheduleStatus;
  onScheduleAction?: (action: ScheduleAction) => Promise<void>;
  onScheduleRefresh?: (manual?: boolean) => Promise<void>;
  mode: "create" | "edit";
  title: string;
  initialNews?: NewsDto;
  isSubmitting: boolean;
  isPublishing?: boolean;
  canWithdraw?: boolean;
  onWithdraw?: (target: WithdrawNewsRequest) => Promise<void>;
  submitError?: unknown;
  versionConflict?: boolean;
  refreshError?: string;
  onReloadLatest?: () => Promise<NewsDto>;
  onPreview?: (version: number) => void;
  initialAiOpen?: boolean;
  onSaveForAi?: (values: NewsFormValues, expectedVersion?: number) => Promise<NewsDto | void>;
  onApplyAi?: (suggestion: NewsSuggestionData, fields: AiDraftField[]) => Promise<NewsDto>;
  onAiRevisionSaved?: (news: NewsDto) => void;
  onBack: () => void;
  onCancel: () => void;
  onSubmit: (
    values: NewsFormValues,
    intent: NewsSubmitIntent,
    expectedRevisionVersion?: number,
  ) => Promise<void> | void;
};

type PendingUpload = {
  file: File;
  objectUrl: string;
  status: "uploading" | "error";
  progress: number;
  error: UploadImageError | null;
};

const { Text } = Typography;
function SectionHeader({ title }: { title: string }) {
  return (
    <div className="col-span-full mt-4 border-b border-[#d9e2ea] pb-2 mb-2 first:mt-0">
      <Text strong className="text-[14px] text-[#06396b]">
        {title}
      </Text>
    </div>
  );
}

export function NewsForm({
  mode,
  title,
  initialNews,
  isSubmitting,
  canWithdraw = false,
  onWithdraw,
  canReview = false,
  onReview,
  scheduleStatus,
  onScheduleAction,
  onScheduleRefresh,
  submitError,
  versionConflict = false,
  refreshError,
  onReloadLatest,
  onPreview,
  initialAiOpen=false,
  onSaveForAi,
  onApplyAi,
  onAiRevisionSaved,
  onBack,
  onCancel,
  onSubmit,
}: NewsFormProps) {
  const { can, user, status:authStatus } = useAuthSession();
  const canGenerate=authStatus==="authenticated" && can("news.generate") && can("news.update") && (mode==="edit"||can("news.create"));
  const canUpload = can("news.upload");
  const canPickMedia = can("news.view") && can("media_assets.view");
  const [coverPickerOpen, setCoverPickerOpen] = useState(false);
  const categoryOptions = useNewsCategoryOptions(100);
  const form = useForm<NewsFormValues>({
    resolver: zodResolver(newsFormSchema),
    defaultValues: valuesFromNews(initialNews),
    mode: "onBlur",
    shouldFocusError: true,
  });
  const { control, formState, handleSubmit, reset, setValue, watch, getValues } = form;
  const submitLock = useRef(false);
  const uploadToken = useRef(0);
  const [publishAttempted, setPublishAttempted] = useState(false);
  const [galleryAttempted, setGalleryAttempted] = useState(false);
  const [aiOpen,setAiOpen]=useState(initialAiOpen);
  const [aiSaving,setAiSaving]=useState(false);
  const [aiApplying,setAiApplying]=useState(false);
  const [aiSavedNotice,setAiSavedNotice]=useState("");
  const aiLock=useRef(false);
  const alive=useRef(true);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  const [copyText, setCopyText] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState("");
  const [reloading, setReloading] = useState(false);
  const [reloadError, setReloadError] = useState<string | null>(null);
  const [returnReason, setReturnReason] = useState("");
  const [displayedNews, setDisplayedNews] = useState(initialNews);
  const [withdrawalTarget, setWithdrawalTarget] = useState<(WithdrawNewsRequest & { title: string }) | null>(null);
  const evidenceKey=`${user?.id??""}:${displayedNews?.id??""}:${displayedNews?.revisionVersion??0}:${displayedNews?.reviewState??""}`;
  const [aiEvidenceKey,setAiEvidenceKey]=useState<string|null>(null);
  const aiEvidenceReady=authStatus==="authenticated"&&aiEvidenceKey===evidenceKey;
  const [approvalTarget, setApprovalTarget] = useState<{ id: string; version: number; title: string } | null>(null);
  const workingVersion = useRef(initialNews?.revisionVersion);
  const displayedReviewState = useRef(initialNews?.reviewState);
  const hydratedNewsId = useRef<string | null>(null);
  const [newerDataAvailable, setNewerDataAvailable] = useState(false);
  const [pendingUpload, setPendingUpload] = useState<PendingUpload | null>(
    null,
  );
  const pendingUploadRef = useRef<PendingUpload | null>(null);
  const apiError = submitError ? toDashboardApiError(submitError) : null;
  const categoryApiError = categoryOptions.error
    ? toDashboardApiError(categoryOptions.error)
    : null;
  const categoryItems = categoryOptions.data?.data ?? [];
  const categoryIds = useMemo(
    () => new Set(categoryItems.map((category) => category.id)),
    [categoryItems],
  );
  const currentCategoryId = initialNews?.categoryId ?? null;
  const missingCurrentCategory =
    mode === "edit" &&
    currentCategoryId &&
    categoryOptions.data &&
    !categoryIds.has(currentCategoryId);
  const hasUnsafeCategoryState = Boolean(missingCurrentCategory);
  const isUploading = pendingUpload?.status === "uploading";
  const needsRecovery = versionConflict || newerDataAvailable;
  const formValues = watch();
  const publicationReadiness = assessPublishReadiness(formValues, {
    categoryActive: categoryItems.some(category => category.id === formValues.categoryId && category.status),
  });
  const publicationError = (field: keyof NewsFormValues) =>
    publishAttempted ? publicationReadiness.issues.find(issue => issue.path[0] === field)?.message : undefined;
  const fieldError = (field: keyof NewsFormValues, draftError?: string) =>
    draftError ?? publicationError(field);
  const errorId = (field: keyof NewsFormValues) => `news-${field}-error`;
  const errorHelp = (field: keyof NewsFormValues, draftError?: string) => {
    const error = fieldError(field, draftError);
    return error ? <span id={errorId(field)}>{error}</span> : undefined;
  };
  const errorAttributes = (field: keyof NewsFormValues, draftError?: string) => {
    const invalid = Boolean(fieldError(field, draftError));
    return { "aria-invalid": invalid, "aria-describedby": invalid ? errorId(field) : undefined };
  };
  const aiWorking=aiSaving||aiApplying;
  const formDisabled =
    aiWorking || isSubmitting ||
    reloading ||
    isUploading ||
    categoryOptions.isLoading ||
    hasUnsafeCategoryState;
  const saveDisabled =
    aiWorking || isSubmitting ||
    reloading ||
    needsRecovery ||
    Boolean(pendingUpload) ||
    categoryOptions.isLoading ||
    categoryOptions.isError ||
    hasUnsafeCategoryState;

  useEffect(() => {
    pendingUploadRef.current = pendingUpload;
  }, [pendingUpload]);

  useEffect(() => {
    return () => {
      uploadToken.current += 1;
      if (pendingUploadRef.current) {
        URL.revokeObjectURL(pendingUploadRef.current.objectUrl);
      }
    };
  }, []);

  useEffect(() => {
    if (!initialNews) return;

    const newsIdChanged = hydratedNewsId.current !== initialNews.id;
    const newsVersionChanged =
      workingVersion.current !== initialNews.revisionVersion;

    if (newsIdChanged) {
      workingVersion.current = initialNews.revisionVersion;
      displayedReviewState.current = initialNews.reviewState;
      setDisplayedNews(initialNews);
      reset(valuesFromNews(initialNews));
      hydratedNewsId.current = initialNews.id;
      setNewerDataAvailable(false);
      setPublishAttempted(false);
      setGalleryAttempted(false);
      return;
    }

    if (!newsVersionChanged) {
      if (initialNews.reviewState === "APPROVED" && displayedReviewState.current !== "APPROVED" && !formState.isDirty) {
        reset(valuesFromNews(initialNews));
        setPublishAttempted(false);
        setGalleryAttempted(false);
      }
      displayedReviewState.current = initialNews.reviewState;
      setDisplayedNews(initialNews);
      return;
    }
    // An older cached response must never replace an explicitly adopted revision.
    if (initialNews.revisionVersion && workingVersion.current && initialNews.revisionVersion < workingVersion.current) return;
    if (aiWorking || versionConflict || newerDataAvailable || formState.isDirty || pendingUploadRef.current || (canReview && displayedReviewState.current === "SUBMITTED")) {
      setNewerDataAvailable(true);
      return;
    }

    workingVersion.current = initialNews.revisionVersion;
    displayedReviewState.current = initialNews.reviewState;
    setDisplayedNews(initialNews);
    setReturnReason("");
    reset(valuesFromNews(initialNews));
    setGalleryAttempted(false);
    setNewerDataAvailable(false);
  }, [canReview, formState.isDirty, initialNews, reset, versionConflict, newerDataAvailable, aiWorking]);

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if ((!formState.isDirty && !pendingUpload) || isSubmitting) return;
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [formState.isDirty, isSubmitting, pendingUpload]);

  const confirmIfDirty = (next: () => void) => {
    if(aiLock.current)return;
    if ((!formState.isDirty && !pendingUpload) || window.confirm("Discard unsaved news changes?")) {
      next();
    }
  };

  const reloadLatestNews = async () => {
    if (!initialNews || reloading || aiLock.current || !onReloadLatest) return;
    if (!window.confirm("Reload the latest saved revision? This replaces your unsaved edits. Copy them first if needed.")) return;
    setReloading(true);
    setReloadError(null);
    try {
      const latest = await onReloadLatest();
      uploadToken.current += 1;
      if (pendingUploadRef.current) URL.revokeObjectURL(pendingUploadRef.current.objectUrl);
      pendingUploadRef.current = null;
      setPendingUpload(null);
      workingVersion.current = latest.revisionVersion;
      displayedReviewState.current = latest.reviewState;
      setDisplayedNews(latest);
      setReturnReason("");
      setApprovalTarget(null);
      reset(valuesFromNews(latest));
      setGalleryAttempted(false);
      hydratedNewsId.current = latest.id;
      setNewerDataAvailable(false);
      setPublishAttempted(false);
      setCopyText(null);
      setCopyStatus("");
    } catch {
      setReloadError("Could not load the latest revision. Your edits are still here; copy them or retry.");
    } finally {
      setReloading(false);
    }
  };

  const copyDraft = async () => {
    const value = returnReason.trim() ? JSON.stringify({ ...getValues(), returnReason }, null, 2) : serializeUnsavedNews(getValues());
    try {
      if (!navigator.clipboard) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(value);
      setCopyStatus("Unsaved draft copied.");
      setCopyText(null);
    } catch {
      setCopyText(value);
      setCopyStatus("Clipboard unavailable. Select and copy the draft below.");
    }
  };

  const reviewDisabled = aiWorking || formState.isDirty || isSubmitting || reloading ||
    needsRecovery || Boolean(pendingUpload) || categoryOptions.isLoading || categoryOptions.isError ||
    workingVersion.current !== initialNews?.revisionVersion || !initialNews?.revisionVersion;
  const approvalCurrent = Boolean(approvalTarget && canReview && !needsRecovery && !formState.isDirty &&
    initialNews?.id === approvalTarget.id && initialNews.revisionVersion === approvalTarget.version &&
    initialNews.reviewState === "SUBMITTED" && initialNews.liveSnapshot !== undefined && !refreshError &&
    (!displayedNews?.aiAssisted||aiEvidenceReady));
  // A background refresh is enough to invalidate an open confirmation.
  // The backend still independently locks and checks the precise version.
  useEffect(() => {
    if (approvalTarget && !approvalCurrent) setApprovalTarget(null);
  }, [approvalTarget, approvalCurrent]);

  const reviewRevision = (action: NewsReviewAction) => {
    if (reviewDisabled || !onReview || !displayedNews?.revisionVersion ||
        displayedNews.revisionVersion !== initialNews?.revisionVersion) return;
    if (action !== "submit" && !canReview) return;
    if (action === "return" && !returnReason.trim()) return;
    if (action !== "return") {
      setPublishAttempted(true);
      if (!publicationReadiness.ready) return;
    }
    if (action === "approve") {
      if (displayedNews.liveSnapshot === undefined || refreshError || displayedNews.reviewState !== "SUBMITTED" || (displayedNews.aiAssisted&&!aiEvidenceReady)) return;
      setApprovalTarget({ id: displayedNews.id, version: displayedNews.revisionVersion, title: displayedNews.title });
      return;
    }
    void onReview(action, displayedNews.revisionVersion, action === "return" ? returnReason.trim() : undefined);
  };

  const withdrawalUnavailable = aiWorking || !canWithdraw || !onWithdraw || reloading ||
    needsRecovery || Boolean(refreshError) || formState.isDirty || Boolean(pendingUpload) ||
    initialNews?.publicationStatus !== "PUBLISHED" || !initialNews?.liveSnapshot ||
    !initialNews.revisionVersion || workingVersion.current !== initialNews.revisionVersion;
  const withdrawalDisabled = withdrawalUnavailable || isSubmitting;
  const withdrawalCurrent = Boolean(withdrawalTarget && !withdrawalUnavailable &&
    initialNews?.id === withdrawalTarget.newsId &&
    initialNews.revisionVersion === withdrawalTarget.expectedRevisionVersion &&
    initialNews.liveSnapshot?.version === withdrawalTarget.expectedLiveRevisionVersion);
  useEffect(() => {
    if (withdrawalTarget && !withdrawalCurrent && !isSubmitting) setWithdrawalTarget(null);
  }, [withdrawalTarget, withdrawalCurrent, isSubmitting]);

  const requestWithdrawal = () => {
    if (withdrawalDisabled || !initialNews?.liveSnapshot || !initialNews.revisionVersion) return;
    setWithdrawalTarget({
      newsId: initialNews.id,
      expectedRevisionVersion: initialNews.revisionVersion,
      expectedLiveRevisionVersion: initialNews.liveSnapshot.version,
      title: initialNews.liveSnapshot.title,
    });
  };

  const submit = async (intent: NewsSubmitIntent) => {
    if (submitLock.current || saveDisabled) return;
    const currentValues = getValues();
    // Unchanged historical gallery remains omitted for an article-only edit.
    // New/reordered galleries must pass the API's complete placement contract.
    if (galleryChanged(currentValues.gallery, displayedNews?.gallery) || (currentValues.photoStory && !currentValues.gallery.length)) {
      const problems = galleryValidationIssues(currentValues.gallery,currentValues.photoStory);
      if (problems.length) {
        setGalleryAttempted(true);
        requestAnimationFrame(() => {
          const section = document.getElementById("news-gallery-editor");
          const invalid = section?.querySelector<HTMLElement>('[aria-invalid="true"]') ??
            section?.querySelector<HTMLElement>('button:not([disabled])');
          (invalid ?? section)?.scrollIntoView({ block: "center" });
          invalid?.focus();
        });
        return;
      }
    }
    submitLock.current = true;
    try {
      await handleSubmit(async (values) => {
        setPublishAttempted(false);
        await onSubmit(values, intent, workingVersion.current);
      })();
    } catch {
      // The mutation error is displayed without throwing out of the click handler.
    } finally {
      submitLock.current = false;
    }
  };

  /** Update local editor only when the server returned the exact new revision.
   * Preserve unrelated unsaved fields rather than silently resetting them. */
  const adoptAiRevision=(latest:NewsDto,localEdits:ReturnType<typeof unrelatedLocalEdits>=[])=>{
    workingVersion.current=latest.revisionVersion;
    displayedReviewState.current=latest.reviewState;
    setDisplayedNews(latest);
    hydratedNewsId.current=latest.id;
    setApprovalTarget(null);
    setWithdrawalTarget(null);
    setReturnReason("");
    setPublishAttempted(false);
    setGalleryAttempted(false);
    setNewerDataAvailable(false);
    reset(valuesFromNews(latest));
    for(const {key,value} of localEdits)setValue(key,value,{shouldDirty:true,shouldValidate:true});
    onAiRevisionSaved?.(latest);
  };

  const saveForAi=async()=>{
    if(!canGenerate||!onSaveForAi||aiLock.current||saveDisabled)return;
    aiLock.current=true;
    setAiSaving(true);
    try{
      await handleSubmit(async values=>{
        const latest=await onSaveForAi(values,workingVersion.current);
        if(latest&&alive.current){adoptAiRevision(latest);setAiSavedNotice("Private draft saved. You can generate a suggestion now.");}
      })();
    }finally{aiLock.current=false;if(alive.current)setAiSaving(false);}
  };
  const applyAi=async(suggestion:NewsSuggestionData,fields:AiDraftField[])=>{
    if(!canGenerate||!onApplyAi||aiLock.current||needsRecovery||pendingUploadRef.current||refreshError||
      !displayedNews||suggestion.newsId!==displayedNews.id||suggestion.baseVersion!==workingVersion.current)
      throw new Error("Reload the working revision before applying this suggestion.");
    const local=getValues();
    const edits=unrelatedLocalEdits(valuesFromNews(displayedNews),local,fields);
    const expected=workingVersion.current;
    aiLock.current=true;
    setAiApplying(true);
    try{
      const latest=await onApplyAi(suggestion,fields);
      if(!alive.current)return;
      if(workingVersion.current!==expected || latest.id!==suggestion.newsId || latest.revisionVersion!==suggestion.baseVersion+1 || latest.reviewState!=="DRAFT"){
        setNewerDataAvailable(true);
        throw new Error("The saved revision changed. Your local edits remain; copy them or reload the latest revision.");
      }
      adoptAiRevision(latest,edits);
      setAiSavedNotice(`AI fields saved to private revision ${latest.revisionVersion} · Needs review.`);
    }finally{aiLock.current=false;if(alive.current)setAiApplying(false);}
  };

  const clearCoverAttribution = () => {
    setValue("thumbnailAltText", null, { shouldDirty: true, shouldValidate: true });
    setValue("thumbnailCredit", null, { shouldDirty: true, shouldValidate: true });
  };

  const startUpload = (file: File) => {
    if (!canUpload) return;
    const token = ++uploadToken.current;
    if (pendingUploadRef.current) {
      URL.revokeObjectURL(pendingUploadRef.current.objectUrl);
    }

    const validationError = validateImageFile(file);
    const objectUrl = URL.createObjectURL(file);

    if (validationError) {
      const pending: PendingUpload = { file, objectUrl, status: "error", progress: 0, error: validationError };
      pendingUploadRef.current = pending;
      setPendingUpload(pending);
      return;
    }

    const pending: PendingUpload = { file, objectUrl, status: "uploading", progress: 0, error: null };
    pendingUploadRef.current = pending;
    setPendingUpload(pending);

    uploadNewsImage(file, (percent) => {
      if (uploadToken.current !== token) return;
      setPendingUpload((current) =>
        current ? { ...current, progress: percent } : current,
      );
    })
      .then((response) => {
        if (uploadToken.current !== token) return;
        URL.revokeObjectURL(objectUrl);
        pendingUploadRef.current = null;
        setPendingUpload(null);
        clearCoverAttribution();
        setValue("thumbnailUrl", response.data.url, {
          shouldDirty: true,
          shouldValidate: true,
        });
        setValue("thumbnailPublicId", response.data.publicId ?? null, {
          shouldDirty: true,
          shouldValidate: true,
        });
      })
      .catch((error) => {
        if (uploadToken.current !== token) return;
        setPendingUpload((current) =>
          current
            ? { ...current, status: "error", error: toUploadImageError(error) }
            : current,
        );
      });
  };

  const retryUpload = () => {
    const target = pendingUploadRef.current;
    if (!target) return;
    startUpload(target.file);
  };

  const removeThumbnail = () => {
    uploadToken.current += 1;
    if (pendingUploadRef.current) {
      URL.revokeObjectURL(pendingUploadRef.current.objectUrl);
      pendingUploadRef.current = null;
      setPendingUpload(null);
      return; // Dismiss failed/replaced upload without discarding the saved cover.
    }
    clearCoverAttribution();
    setValue("thumbnailUrl", null, { shouldDirty: true, shouldValidate: true });
    setValue("thumbnailPublicId", null, {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  const categorySelectOptions = (categoryItems as NewsCategoryOptionDto[]).map(
    (category) => ({
      value: category.id,
      label: category.status ? category.name : `${category.name} (Inactive)`,
      disabled: !category.status && category.id !== currentCategoryId,
    }),
  );

  return (
    <div className="grid gap-6">
      <div className="flex min-h-[52px] flex-col items-stretch justify-between gap-4 rounded-xl bg-white px-5 py-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 items-center gap-4">
          <Button
            variant="outline"
            size="lg"
            shape="circle"
            className="font-sans !font-bold text-body-md text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !h-9 !w-9 !rounded !border-0 !bg-[#b82a24] !text-white"
            icon={<ArrowLeftOutlined />}
            aria-label="Back to news"
            disabled={aiWorking}
            onClick={() => confirmIfDirty(onBack)}
          />
          <div className="flex min-w-0 items-center gap-3">
            <h2 className="m-0 truncate text-[18px] font-semibold text-[#4b5563]">
              {title}
            </h2>
            {mode === "edit" && initialNews ? (
              <Tag className="!m-0 !rounded-full !border-0 !bg-[#f0f2f5] !px-3 !py-0.5 !text-xs !font-semibold !text-[#7a8190]">
                {(displayedNews ?? initialNews).publicationStatus === "PUBLISHED"
                  ? "Published"
                  : "Not public"}
              </Tag>
            ) : null}
          </div>
        </div>
        <div className="grid gap-3 sm:flex sm:flex-wrap sm:justify-end">
          {canGenerate&&(onSaveForAi||onApplyAi)?<Button id="news-generate-draft" variant="outline" disabled={aiWorking} aria-expanded={aiOpen} onClick={()=>setAiOpen(value=>!value)}>Generate draft</Button>:null}
          {onPreview && workingVersion.current ? <Button id="news-preview-saved" variant="outline"
            onClick={() => onPreview(workingVersion.current!)} disabled={isSubmitting || reloading || aiWorking}>
            Preview saved revision
          </Button> : null}
          <Button
            variant="outline"
            size="lg"
            shape="round"
            className="font-sans text-body-md !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !h-9 !min-w-[110px] !rounded-full !border-[#b82a24] !font-semibold !text-[#b82a24]"
            disabled={aiWorking}
            onClick={() => confirmIfDirty(onCancel)}
          >
            Cancel
          </Button>
          <Button
            variant="outline"
            size="lg"
            shape="round"
            className="font-sans text-body-md !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !h-9 !min-w-[120px] !rounded-full !border-[#06396b] !bg-[#06396b] !font-semibold !text-white disabled:!border-[#d7dde5] disabled:!bg-[#d7dde5] disabled:!text-white"
            loading={isSubmitting}
            disabled={saveDisabled}
            onClick={() => void submit("draft")}
          >
            Save As Draft
          </Button>
          {initialNews?.publicationStatus === "PUBLISHED" && canWithdraw && onWithdraw ? (
            <Button id="news-withdraw-live" variant="outline"
              disabled={withdrawalDisabled}
              onClick={requestWithdrawal}>
              Withdraw
            </Button>
          ) : null}
        </div>
      </div>

      {aiSavedNotice?<Alert type="success" showIcon message={aiSavedNotice}/>:null}
      {canGenerate&&aiOpen&&(onSaveForAi||onApplyAi)?(
        <AiDraftPanel key={`${user?.id??""}:${displayedNews?.id??"new"}:${workingVersion.current??0}`}
          story={displayedNews?.id&&workingVersion.current?{id:displayedNews.id,version:workingVersion.current}:undefined}
          current={formValues} dirty={formState.isDirty}
          blocked={Boolean(needsRecovery||refreshError||pendingUpload||isSubmitting||categoryOptions.isLoading||categoryOptions.isError||hasUnsafeCategoryState)}
          saving={aiSaving} applying={aiApplying}
          onSave={saveForAi} onApply={applyAi} onClose={()=>{setAiOpen(false);document.getElementById("news-generate-draft")?.focus();}}/>
      ):null}

      {initialNews?.publicationStatus === "PUBLISHED" && canWithdraw && (formState.isDirty || pendingUpload) ? (
        <p role="status" className="m-0 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">Save or discard your unsaved edits before withdrawing. Saving a draft never removes the public copy.</p>
      ) : null}
      {withdrawalTarget ? <ConfirmModal
        open={withdrawalCurrent}
        intent="default" danger
        title={`Withdraw “${withdrawalTarget.title}” (live revision ${withdrawalTarget.expectedLiveRevisionVersion})?`}
        description={`This removes the public story and its homepage lead placement. Saved working revision ${withdrawalTarget.expectedRevisionVersion} and all earlier versions remain recoverable. Republication requires a new submitted revision and human approval.`}
        confirmText="Withdraw public copy"
        cancelText="Keep published"
        initialFocus="cancel"
        onCancel={() => setWithdrawalTarget(null)}
        onConfirmed={() => setWithdrawalTarget(null)}
        onConfirm={async () => {
          if (!withdrawalCurrent || !onWithdraw || isSubmitting) throw new Error("Publication changed. Reload it before withdrawing.");
          await onWithdraw({
            newsId: withdrawalTarget.newsId,
            expectedRevisionVersion: withdrawalTarget.expectedRevisionVersion,
            expectedLiveRevisionVersion: withdrawalTarget.expectedLiveRevisionVersion,
          });
        }}
      /> : null}

      {displayedNews?.reviewState && onReview ? (
        <section aria-label="Editorial review" className="grid min-w-0 gap-3 rounded-lg bg-white p-5">
          <Text strong>Revision {displayedNews.revisionVersion} · {newsReviewLabel[displayedNews.reviewState]}</Text>
          {displayedNews.reviewReason ? <Alert type="info" showIcon message="Reviewer feedback" description={displayedNews.reviewReason} /> : null}
          {displayedNews.reviewState === "SUBMITTED" && canReview ? <NewsReviewSnapshotPanel news={displayedNews} evidenceKey={evidenceKey} acknowledged={aiEvidenceReady} onAcknowledge={setAiEvidenceKey} /> : null}
          {needsRecovery ? <Text>Reload the current revision before reviewing it. The snapshot above remains the version you opened.</Text> : null}
          {formState.isDirty ? <Text>Save your edits before submitting or reviewing this revision.</Text> : null}
          {scheduleStatus && onScheduleAction && onScheduleRefresh && authStatus === "authenticated" && can("news.view") ? (
            <NewsSchedulePanel key={evidenceKey} news={displayedNews}
              canSchedule={canReview && displayedNews.reviewState === "SUBMITTED" && !reviewDisabled &&
                displayedNews.liveSnapshot !== undefined && !refreshError && initialNews?.reviewState === "SUBMITTED" &&
                displayedNews.revisionVersion === initialNews.revisionVersion && publicationReadiness.ready}
              canCancel={canReview && !reviewDisabled && !refreshError && displayedNews.reviewState === "APPROVED" &&
                displayedNews.revisionVersion === initialNews?.revisionVersion}
              busy={isSubmitting || reloading || aiWorking} aiEvidenceReviewed={aiEvidenceReady}
              status={scheduleStatus} onAction={onScheduleAction} onRefresh={onScheduleRefresh} />
          ) : null}
          {displayedNews.reviewState === "DRAFT" ? (
            <Button disabled={reviewDisabled}
              onClick={() => reviewRevision("submit")}>
              Submit for review
            </Button>
          ) : null}
          {displayedNews.reviewState === "RETURNED" ? (
            <Text>Make the requested changes and save a new draft before resubmitting.</Text>
          ) : null}
          {displayedNews.reviewState === "SUBMITTED" && canReview ? (
            <>
              <label className="grid gap-1">
                <span className="font-semibold">Return explanation (required to return)</span>
                <span className="text-sm text-slate-600">Private reviewer feedback; never published as a correction note.</span>
                <Input.TextArea aria-label="Return explanation" maxLength={2000}
                  value={returnReason} onChange={event => setReturnReason(event.target.value)} disabled={isSubmitting || reloading} />
              </label>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline"
                  disabled={reviewDisabled || !returnReason.trim()}
                  onClick={() => reviewRevision("return")}>
                  Return for changes
                </Button>
                <Button disabled={reviewDisabled || displayedNews.liveSnapshot === undefined || Boolean(refreshError) || (displayedNews.aiAssisted&&!aiEvidenceReady)}
                  onClick={() => reviewRevision("approve")}>
                  Approve and publish
                </Button>
              </div>
            </>
          ) : null}
        </section>
      ) : null}

      {approvalTarget ? <ConfirmModal
        open={approvalCurrent}
        intent="approve"
        title={`Approve “${approvalTarget.title}” (revision ${approvalTarget.version})?`}
        description="Review the exact saved snapshot and live comparison. Confirm the facts, quotes, sources, and attribution yourself. Approval publishes this revision immediately; it does not schedule a release."
        confirmText="Approve and publish now"
        cancelText="Keep reviewing"
        initialFocus="cancel"
        onCancel={() => setApprovalTarget(null)}
        onConfirmed={() => setApprovalTarget(null)}
        onConfirm={async () => {
          if (!approvalCurrent || !onReview) throw new Error("Revision changed. Reload it before reviewing.");
          await onReview("approve", approvalTarget.version,undefined,displayedNews?.aiAssisted===true&&aiEvidenceReady);
        }}
      /> : null}
      <div className="grid gap-4 rounded-lg bg-white px-5 py-5 md:px-6">
        {apiError ? (
          <Alert type="error" showIcon message={apiError.message} />
        ) : null}
        {categoryOptions.isError ? (
          <Alert
            type="error"
            showIcon
            message={
              categoryApiError?.message ?? "Unable to load news categories."
            }
            action={
              <Button
                variant="outline"
                size="md"
                shape="round"
                className="font-sans !font-bold text-body-sm !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
                onClick={() => void categoryOptions.refetch()}
              >
                Retry
              </Button>
            }
          />
        ) : null}
        {hasUnsafeCategoryState ? (
          <Alert
            type="warning"
            showIcon
            message="This news item cannot be safely edited"
            description="Its current category is no longer available in the category lookup."
          />
        ) : null}
        {refreshError ? <Alert type="warning" showIcon message={refreshError}
          description="The saved article could not be refreshed. Your current form has been retained." /> : null}
        {needsRecovery ? (
          <div className="grid min-w-0 gap-3" role="status">
            <Alert type="warning" showIcon
              message="Revision conflict or newer news data"
              description="Your unsaved changes were preserved. Copy them before replacing this form with the latest saved revision." />
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => void copyDraft()} disabled={reloading}>
                Copy unsaved draft
              </Button>
              <Button variant="outline" onClick={() => void reloadLatestNews()} loading={reloading} disabled={!onReloadLatest || reloading}>
                Reload latest revision
              </Button>
            </div>
            {copyStatus ? <Text>{copyStatus}</Text> : null}
            {copyText !== null ? <Input.TextArea aria-label="Copy unsaved draft text" readOnly
              value={copyText} autoSize={{ minRows: 4, maxRows: 8 }}
              onFocus={event => event.target.select()} /> : null}
            {reloadError ? <Alert type="error" showIcon message={reloadError} /> : null}
          </div>
        ) : null}
        {galleryAttempted && galleryValidationIssues(formValues.gallery,formValues.photoStory).length > 0 &&
          <Alert type="warning" showIcon message="Complete the highlighted photo story fields before saving." />}
        {publishAttempted && !publicationReadiness.ready ? (
          <Alert type="warning" showIcon message="Complete the highlighted publication fields before review."
            description="You can still save an incomplete article as a draft." />
        ) : null}

        <Form
          layout="vertical"
          className="product-form-surface grid w-full gap-1"
        >
          <div className="grid gap-x-5 md:grid-cols-2">
            <SectionHeader
              title={mode === "edit" ? "Article Details" : "Basic Information"}
            />

            <Controller
              control={control}
              name="thumbnailUrl"
              render={({ field, fieldState }) => (
                <Form.Item
                  className="col-span-full"
                  label="Thumbnail"
                  required={publishAttempted}
                  validateStatus={fieldError("thumbnailUrl", fieldState.error?.message) ? "error" : undefined}
                  help={errorHelp("thumbnailUrl", fieldState.error?.message)}
                >
                  {field.value || pendingUpload ? (
                    <div className="relative overflow-hidden rounded-2xl border border-[#d9e2ea] bg-[#f8fafc]">
                      <img
                        className="h-[220px] w-full object-cover md:h-[340px]"
                        src={pendingUpload?.objectUrl ?? field.value ?? ""}
                        alt="News thumbnail"
                      />
                      <Button
                        variant="danger"
                        size="lg"
                        shape="circle"
                        className="font-sans !font-bold text-body-md disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !absolute !right-3 !top-3 !h-10 !w-10 !rounded-xl !bg-white"
                        icon={<DeleteOutlined />}
                        disabled={formDisabled && !pendingUpload}
                        onClick={removeThumbnail}
                        aria-label={pendingUpload ? "Dismiss pending upload" : "Remove thumbnail"}
                      />
                      {pendingUpload ? (
                        <div className="absolute inset-x-0 bottom-0 bg-white/95 px-4 py-3">
                          {pendingUpload.status === "uploading" ? (
                            <Progress
                              percent={pendingUpload.progress}
                              size="small"
                            />
                          ) : (
                            <Space wrap>
                              <Text type="danger" role="alert">
                                {pendingUpload.error?.message}
                              </Text>
                              <Button
                                variant="outline"
                                size="md"
                                shape="round"
                                className="font-sans !font-bold text-body-sm !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
                                disabled={!canUpload}
                                onClick={retryUpload}
                              >
                                Retry
                              </Button>
                            </Space>
                          )}
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <FileUploadDropzone
                      accept="image/png,image/jpeg"
                      disabled={formDisabled || !canUpload}
                      hint={canUpload ? "PNG, JPG up to 5MB" : "Image uploads require editorial upload permission."}
                      onFilesSelected={([file]) => {
                        if (file) startUpload(file);
                      }}
                    />
                  )}
                  {canPickMedia && !pendingUpload && <Button variant="outline" type="button" disabled={formDisabled}
                    onClick={() => setCoverPickerOpen(true)}>Choose existing cover image</Button>}
                  <MediaPicker open={coverPickerOpen && canPickMedia} placement="cover" onCancel={() => setCoverPickerOpen(false)}
                    onSelect={({ asset, altText, credit }) => {
                      if (formDisabled || !canPickMedia || pendingUploadRef.current) return;
                      setValue("thumbnailUrl", asset.url, { shouldDirty: true, shouldValidate: true });
                      setValue("thumbnailPublicId", asset.publicId, { shouldDirty: true, shouldValidate: true });
                      setValue("thumbnailAltText", altText || null, { shouldDirty: true, shouldValidate: true });
                      setValue("thumbnailCredit", credit, { shouldDirty: true, shouldValidate: true });
                      setCoverPickerOpen(false);
                    }} />
                  {field.value && !pendingUpload && canUpload ? (
                    <div className="mt-3">
                      <FileUploadDropzone compact accept="image/png,image/jpeg"
                        disabled={formDisabled} title="Replace cover image"
                        hint="PNG, JPG up to 5MB. Successful replacement clears the old alt text and credit."
                        onFilesSelected={([file]) => { if (file) startUpload(file); }} />
                    </div>
                  ) : null}
                </Form.Item>
              )}
            />

            <Controller
              control={control}
              name="categoryId"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="Category"
                  required={publishAttempted}
                  validateStatus={fieldError("categoryId", fieldState.error?.message) ? "error" : undefined}
                  help={errorHelp("categoryId", fieldState.error?.message)}
                >
                  <Select aria-label="Category" {...errorAttributes("categoryId", fieldState.error?.message)}
                    {...field}
                    allowClear
                    loading={categoryOptions.isLoading}
                    disabled={formDisabled}
                    options={categorySelectOptions}
                    placeholder="Select categories"
                    value={field.value ?? undefined}
                    onChange={(value) => field.onChange(value ?? null)}
                  />
                </Form.Item>
              )}
            />
            <Controller
              control={control}
              name="title"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="Title"
                  required
                  validateStatus={fieldError("title", fieldState.error?.message) ? "error" : undefined}
                  help={errorHelp("title", fieldState.error?.message)}
                >
                  <Input aria-label="Title" {...errorAttributes("title", fieldState.error?.message)}
                    {...field}
                    disabled={formDisabled}
                    placeholder="Input news title"
                    onChange={(event) => {
                      field.onChange(event);
                      setValue("slug", createSlug(event.target.value), {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                    }}
                  />
                </Form.Item>
              )}
            />
            <Controller
              control={control}
              name="author"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="Author"
                  required={publishAttempted}
                  validateStatus={fieldError("author", fieldState.error?.message) ? "error" : undefined}
                  help={errorHelp("author", fieldState.error?.message)}
                >
                  <Input aria-label="Author" {...errorAttributes("author", fieldState.error?.message)}
                    {...field}
                    value={field.value ?? ""}
                    disabled={formDisabled||Boolean(formValues.authorProfileId)}
                    placeholder="Input author name"
                  />
                </Form.Item>
              )}
            />
            {authStatus === "authenticated" && user && can("news.view") ? <NewsAuthorPicker
              userId={String(user.id)} disabled={formDisabled}
              selectedId={formValues.authorProfileId} byline={formValues.author}
              initialProfile={displayedNews?.authorProfile}
              onSelect={profile=>{
                setValue("authorProfileId",profile.id,{shouldDirty:true,shouldValidate:true});
                setValue("author",profile.displayName,{shouldDirty:true,shouldValidate:true});
              }}
              onClear={()=>setValue("authorProfileId",null,{shouldDirty:true,shouldValidate:true})}
            /> : null}
            {authStatus === "authenticated" && user && can("news.view") ? <NewsTopicPicker
              userId={String(user.id)} disabled={formDisabled} canManage={can("news.publish")}
              selectedIds={formValues.topicIds??[]}
              initialTopics={displayedNews?.topics?.flatMap((topic,index)=>displayedNews.topicIds?.[index]?[{...topic,id:displayedNews.topicIds[index]}]:[])}
              onChange={ids=>setValue("topicIds",ids,{shouldDirty:true,shouldValidate:true})}
            /> : null}
            <Controller
              control={control}
              name="thumbnailAltText"
              render={({ field, fieldState }) => (
                <Form.Item label="Cover image alt text" help={errorHelp("thumbnailAltText", fieldState.error?.message)}
                  validateStatus={fieldError("thumbnailAltText", fieldState.error?.message) ? "error" : undefined}>
                  <Input aria-label="Cover image alt text" placeholder="Describe what is visible in the selected image" {...errorAttributes("thumbnailAltText", fieldState.error?.message)} {...field} value={field.value ?? ""} maxLength={300} disabled={formDisabled} />
                </Form.Item>
              )}
            />
            <Controller
              control={control}
              name="thumbnailCredit"
              render={({ field, fieldState }) => (
                <Form.Item label="Cover image credit (optional)" help={errorHelp("thumbnailCredit", fieldState.error?.message)}
                  validateStatus={fieldError("thumbnailCredit", fieldState.error?.message) ? "error" : undefined}>
                  <Input aria-label="Cover image credit" placeholder="Photographer or source" {...errorAttributes("thumbnailCredit", fieldState.error?.message)} {...field} value={field.value ?? ""} maxLength={300} disabled={formDisabled} />
                </Form.Item>
              )}
            />
            <Controller
              control={control}
              name="metaDescription"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="Meta Description"
                  validateStatus={fieldError("metaDescription", fieldState.error?.message) ? "error" : undefined}
                  help={errorHelp("metaDescription", fieldState.error?.message)}
                >
                  <Input.TextArea aria-label="Meta Description" {...errorAttributes("metaDescription", fieldState.error?.message)}
                    {...field}
                    value={field.value ?? ""}
                    disabled={formDisabled}
                    rows={3}
                    maxLength={300}
                    showCount
                    placeholder="Short description used for search engines and social sharing"
                  />
                </Form.Item>
              )}
            />

            {mode === "edit" && initialNews?.publishedAt ? <>
              <SectionHeader title="Public correction" />
              <div className="col-span-full grid gap-3">
                <Controller control={control} name="materialCorrection" render={({ field }) => (
                  <label className="flex items-start gap-2 font-semibold">
                    <input type="checkbox" aria-label="Material correction" checked={field.value} ref={field.ref}
                      onBlur={field.onBlur} disabled={formDisabled}
                      onChange={event => {
                        field.onChange(event.target.checked);
                        if (!event.target.checked) setValue("correctionNote", null, { shouldDirty: true, shouldValidate: true });
                      }} />
                    <span>Material correction (readers need to know what changed)</span>
                  </label>
                )} />
                <p className="m-0 text-sm text-slate-600">This note becomes public only after the exact proposed revision is approved. Earlier published correction notices remain visible. Reviewer feedback is private.</p>
                {formValues.materialCorrection ? <Controller control={control} name="correctionNote" render={({ field, fieldState }) => (
                  <Form.Item label="Public correction note" required={publishAttempted}
                    validateStatus={fieldError("correctionNote", fieldState.error?.message) ? "error" : undefined}
                    help={errorHelp("correctionNote", fieldState.error?.message)}>
                    <Input.TextArea aria-label="Public correction note" {...errorAttributes("correctionNote", fieldState.error?.message)} {...field}
                      value={field.value ?? ""} disabled={formDisabled} rows={3} maxLength={2000} showCount
                      placeholder="Explain the material change clearly to readers." />
                  </Form.Item>
                )} /> : null}
              </div>
            </> : null}

            <SectionHeader title="Photo story" />
            <NewsVideoFields value={formValues.video} cover={formValues.thumbnailUrl}
              altText={formValues.thumbnailAltText} disabled={formDisabled}
              canPick={canPickMedia&&!pendingUpload} onPick={()=>setCoverPickerOpen(true)}
              onChange={video=>setValue("video",video,{shouldDirty:true,shouldValidate:true})}
              reviewIssue={publicationError("video")}/>
            <NewsGalleryEditor form={form} disabled={formDisabled} canPickMedia={canPickMedia}
              showValidation={galleryAttempted || publishAttempted}
              serverIssues={apiError?.issues} serverMessage={apiError?.message} />
            <SectionHeader title="Content" />
            <Controller
              control={control}
              name="content"
              render={({ field, fieldState }) => (
                <Form.Item
                  className="col-span-full"
                  label="Content"
                  validateStatus={fieldError("content", fieldState.error?.message) ? "error" : undefined}
                  help={errorHelp("content", fieldState.error?.message)}
                >
                  <RichTextEditor
                    uploadImage={uploadNewsImage}
                    enableMediaPicker={canPickMedia}
                    imageUploadDisabled={!canUpload}
                    value={field.value}
                    ariaLabel="News content"
                    ariaInvalid={Boolean(fieldError("content", fieldState.error?.message))}
                    ariaDescribedBy={fieldError("content", fieldState.error?.message) ? errorId("content") : undefined}
                    disabled={formDisabled}
                    placeholder="Write your news and insight content here"
                    onBlur={field.onBlur}
                    onChange={field.onChange}
                  />
                </Form.Item>
              )}
            />
          </div>
        </Form>
      </div>
    </div>
  );
}
