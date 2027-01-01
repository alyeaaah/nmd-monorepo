import { Button } from "@repo/ui/button";
import type { WithdrawNewsRequest } from "@repo/shared-schema";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Alert, Spin, Typography, message } from "antd";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { authKeys, useAuthSession } from "../../hooks/useAuth";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import {
  newsKeys,
  NewsApiClient,
  NewsSuggestionApiClient,
  NewsSchedulingApiClient,
  newsScheduleKey,
  useNewsSchedule,
  NewsWithdrawalApiClient,
  refreshAfterNewsMutation,
  useNewsDetail,
  useUpdateNews,
} from "../../hooks/news";
import { NewsPublicationHistory } from "./NewsPublicationHistory";
import { NewsRevisionPreview } from "./NewsRevisionPreview";
import { NewsForm, type NewsReviewAction, type NewsSubmitIntent } from "./NewsForm";
import { newsListReturnPath } from "./newsNavigation";
import {
  toUpdateNewsRequest,
  type NewsFormValues,
} from "./newsFormSchema";

const { Paragraph, Title } = Typography;

export function NewsEditPage() {
  const { id } = useParams();
  const { can, user, status: authStatus, refreshSession } = useAuthSession();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const previewVersion = searchParams.get("previewVersion");
  const wasPreviewOpen = useRef(false);
  const previewTriggerId = useRef<string | null>(null);
  useEffect(() => {
    if (wasPreviewOpen.current && previewVersion === null) {
      const trigger = previewTriggerId.current ? document.getElementById(previewTriggerId.current) : null;
      (trigger ?? document.getElementById("news-preview-saved"))?.focus();
      previewTriggerId.current = null;
    }
    wasPreviewOpen.current = previewVersion !== null;
  }, [previewVersion]);
  const returnPath = newsListReturnPath(searchParams);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const news = useNewsDetail(id);
  const schedule = useNewsSchedule(id, authStatus === "authenticated" && can("news.view") ? user?.id : undefined);
  const updateNews = useUpdateNews(id ?? "0");
  const withdrawal = useMutation(async (target: WithdrawNewsRequest) => {
    if (!id || target.newsId !== id) throw new Error("Missing or mismatched news ID");
    return NewsWithdrawalApiClient.withdrawNews(target, { params: { id } });
  });
  const review = useMutation(async (input: { action: NewsReviewAction; version: number; reason?: string; aiEvidenceReviewed?:boolean }) => {
    if (!id) throw new Error("Missing news ID");
    const target = { newsId: id, version: input.version };
    const config = { params: { id } };
    if (input.action === "submit") return NewsApiClient.submitNewsRevision(target, config);
    if (input.action === "return") return NewsApiClient.returnNewsRevision({ ...target, reason: input.reason ?? "" }, config);
    return NewsApiClient.approveNewsRevision({...target,...(input.aiEvidenceReviewed?{aiEvidenceReviewed:true as const}:{})}, config);
  });
  const [scheduleWorking, setScheduleWorking] = useState(false);
  const [schedulePermissionError, setSchedulePermissionError] = useState<string | null>(null);
  const scheduleIdentity = user?.id && id ? user.id + ":" + id : null;
  const schedulePermissionBlocked = scheduleIdentity !== null && schedulePermissionError === scheduleIdentity;
  const isSubmittingRef = useRef(false);
  const [conflictId, setConflictId] = useState<string | null>(null);
  const apiError = news.error ? toDashboardApiError(news.error) : null;
  const refreshScheduleState = async (manual = false) => {
    if (manual) await queryClient.invalidateQueries({ queryKey: authKeys.me });
    const [latest, release] = await Promise.all([news.refetch(), schedule.refetch()]);
    if (latest.isError || release.isError) throw latest.error ?? release.error ?? new Error("Unable to verify release state");
    await refreshAfterNewsMutation(queryClient, { newsId: id });
    if (manual) setSchedulePermissionError(null);
  };
  const goBack = () => navigate(returnPath);
  const openPreview = (version: number) => {
    previewTriggerId.current = document.activeElement?.id || null;
    const next = new URLSearchParams(searchParams);
    next.set("previewVersion", String(version));
    setSearchParams(next, { state: { ...(location.state ?? {}), privatePreviewFromEditor: true } });
  };
  const selectPreviewVersion = (version: string) => {
    const next = new URLSearchParams(searchParams);
    next.set("previewVersion", version);
    setSearchParams(next, { replace: true, state: location.state });
  };
  const closePreview = useCallback(() => {
    if (location.state?.privatePreviewFromEditor) {
      navigate(-1);
    } else {
      const next = new URLSearchParams(location.search);
      next.delete("previewVersion");
      setSearchParams(next, { replace: true });
    }
  }, [location.search, location.state, navigate, setSearchParams]);

  if (!id) {
    return (
      <NewsNotFoundState
        message="The news URL is missing an id."
        returnPath={returnPath}
      />
    );
  }

  if (news.isLoading) {
    return (
      <div className="route-loader !min-h-[320px]">
        <Spin size="large" />
      </div>
    );
  }

  if (!news.data && apiError?.kind === "notFound") {
    return (
      <NewsNotFoundState
        message="The requested news item was not found."
        returnPath={returnPath}
      />
    );
  }

  if (news.isError && !news.data) {
    return (
      <Alert
        type="error"
        showIcon
        message={apiError?.message ?? "Unable to load this news item."}
        action={<Button variant="outline" onClick={() => void news.refetch()}>Retry</Button>}
      />
    );
  }

  if (!news.data) {
    return (
      <NewsNotFoundState
        message="The requested news item was not found."
        returnPath={returnPath}
      />
    );
  }

  const newsData = news.data.data;
  const handleSubmit = async (
    values: NewsFormValues,
    intent: NewsSubmitIntent,
    expectedRevisionVersion?: number,
  ) => {
    if (!id || isSubmittingRef.current) return;
    isSubmittingRef.current = true;

    try {
      const response = await updateNews.mutateAsync(
        toUpdateNewsRequest(values, { expectedRevisionVersion, originalGallery: newsData.gallery }),
      );
      queryClient.setQueryData(newsKeys.detail(id), response);
      message.success("Draft saved.");
      void refreshAfterNewsMutation(queryClient, { newsId: id }).catch(() => {
        message.warning(
          "News saved. Refresh if the changes are not visible yet.",
        );
      });
      goBack();
    } catch (error) {
      if (toDashboardApiError(error).kind === "conflict") setConflictId(id);
      throw error;
    } finally {
      isSubmittingRef.current = false;
    }
  };

  return (
    <div className="grid gap-5">
      <div>
        <Title level={2} className="!mb-1 !text-[#06396b]">
          News &amp; Insight
        </Title>
        <Paragraph className="!mb-0 text-slate-500">
          Edit draft articles, manage categories, and prepare content for
          publishing.
        </Paragraph>
      </div>

      {schedulePermissionBlocked ? <Alert type="warning" showIcon
        message="Publishing permission changed or could not be verified. Refresh publishing permissions before attempting another decision."
        action={<Button type="button" variant="outline" disabled={scheduleWorking}
          onClick={() => void refreshScheduleState(true).catch(() => message.warning("Unable to verify publishing permissions. Try again after reconnecting."))}>Refresh publishing permissions</Button>} /> : null}
      <NewsForm
        mode="edit"
        title="Edit News & Insight"
        key={id}
        initialNews={newsData}
        onPreview={openPreview}
        initialAiOpen={Boolean(location.state?.openAiDraft)}
        onSaveForAi={async(values,expectedRevisionVersion)=>{
          if(!id||isSubmittingRef.current)throw new Error("A save is already in progress.");
          isSubmittingRef.current=true;
          try{
            const response=await updateNews.mutateAsync(toUpdateNewsRequest(values,{expectedRevisionVersion,originalGallery:newsData.gallery}));
            return response.data;
          }catch(error){if(toDashboardApiError(error).kind==="conflict")setConflictId(id);throw error;}
          finally{isSubmittingRef.current=false;}
        }}
        onApplyAi={async(suggestion,fields)=>{
          if(!id||isSubmittingRef.current||suggestion.newsId!==id)throw new Error("The working revision changed.");
          isSubmittingRef.current=true;
          try{
            const applied=await NewsSuggestionApiClient.applyNewsSuggestion({
              expectedRevisionVersion:suggestion.baseVersion,fields,
            },{params:{id,suggestionId:suggestion.suggestionId},timeout:15000});
            if(applied.data.newsId!==id||applied.data.suggestionId!==suggestion.suggestionId||
              applied.data.revisionVersion!==suggestion.baseVersion+1)throw new Error("Apply result did not match the requested revision.");
            const latest=await NewsApiClient.getNews({params:{id},timeout:15000});
            if(latest.data.revisionVersion!==applied.data.revisionVersion||latest.data.reviewState!=="DRAFT"){
              setConflictId(id);throw new Error("A newer revision exists. Your local changes are preserved.");
            }
            return latest.data;
          }catch(error){if(toDashboardApiError(error).kind==="conflict")setConflictId(id);throw error;}
          finally{isSubmittingRef.current=false;}
        }}
        onAiRevisionSaved={latest=>{
          queryClient.setQueryData(newsKeys.detail(id),{data:latest});
          review.reset();withdrawal.reset();updateNews.reset();
          setConflictId(null);
          void refreshAfterNewsMutation(queryClient,{newsId:id}).catch(()=>message.warning("Draft saved. Refresh the newsroom if needed."));
        }}
        versionConflict={conflictId === id}
        refreshError={news.isError ? apiError?.message : undefined}
        onReloadLatest={async () => {
          const latest = await news.refetch();
          if (latest.isError || !latest.data) throw latest.error ?? new Error("Unable to load the latest revision.");
          updateNews.reset();
          review.reset();
          withdrawal.reset();
          setConflictId(null);
          return latest.data.data;
        }}
        isSubmitting={updateNews.isLoading || review.isLoading || withdrawal.isLoading || scheduleWorking}
        scheduleStatus={schedule.isError ? { state: "error" } : schedule.isSuccess ? { state: "ready", job: schedule.data.data } : { state: "loading" }}
        onScheduleRefresh={refreshScheduleState}
        onScheduleAction={async action => {
          if (!user || !can("news.publish") || schedulePermissionBlocked || !id || action.newsId !== id || action.version !== newsData.revisionVersion || isSubmittingRef.current)
            throw new Error("The reviewed revision or permission changed.");
          isSubmittingRef.current = true; setScheduleWorking(true);
          try {
            if (action.kind === "schedule") {
              if (newsData.reviewState !== "SUBMITTED") throw new Error("This revision must be submitted for human review.");
              const response = await NewsSchedulingApiClient.approveScheduledNews({
                newsId: id, version: action.version, schedule: action.schedule,
                ...(action.aiEvidenceReviewed ? { aiEvidenceReviewed: true as const } : {}),
              }, { params: { id }, timeout: 15000 });
              queryClient.setQueryData(newsKeys.detail(id), response);
              message.success("Revision approved and queued for future release.");
            } else {
              const response = await NewsSchedulingApiClient.cancelNewsSchedule({
                newsId: id, version: action.version, scheduleId: action.scheduleId,
              }, { params: { id }, timeout: 15000 });
              queryClient.setQueryData(newsScheduleKey(id, user.id), response);
              message.success("Scheduled release cancelled.");
            }
            await refreshScheduleState();
          } catch (error) {
            const kind = toDashboardApiError(error).kind;
            if (kind === "forbidden" || kind === "unauthorized") {
              setSchedulePermissionError(scheduleIdentity);
              refreshSession();
            }
            throw error;
          } finally { isSubmittingRef.current = false; setScheduleWorking(false); }
        }}
        canReview={can("news.publish") && !schedulePermissionBlocked}
        onReview={async (action, version, reason, aiEvidenceReviewed) => {
          if (isSubmittingRef.current) return;
          isSubmittingRef.current = true;
          try {
            const response = await review.mutateAsync({ action, version, reason, aiEvidenceReviewed });
            queryClient.setQueryData(newsKeys.detail(id), response);
            message.success(action === "submit" ? "Submitted for review." : action === "return" ? "Returned for changes." : "Revision approved and published.");
            await refreshAfterNewsMutation(queryClient, { newsId: id }).catch(() => {
              message.warning("Review saved. Refresh the newsroom to see the latest queue.");
            });
          } catch (error) {
            if (toDashboardApiError(error).kind === "conflict") setConflictId(id);
            // The form displays mutation errors; the approval modal must also stay open on failure.
            if(action==="approve")throw error;
          } finally {
            isSubmittingRef.current = false;
          }
        }}
        canWithdraw={can("news.publish") && can("news.update") && !schedulePermissionBlocked}
        onWithdraw={async (target) => {
          if (isSubmittingRef.current) return;
          isSubmittingRef.current = true;
          try {
            const response = await withdrawal.mutateAsync(target);
            queryClient.setQueryData(newsKeys.detail(id), response);
            if (response.publicCacheRefresh === "revalidated") {
              message.success("Public copy withdrawn. Saved revisions remain recoverable.");
            } else {
              message.warning(
                response.publicCacheRefresh === "not_configured"
                  ? "Withdrawn in the database, but public cache refresh is not configured. Cached pages may still be visible; contact the operator."
                  : "Withdrawn in the database, but public cache refresh failed. Cached pages may still be visible until the operator retries the purge.",
                8,
              );
            }
            await refreshAfterNewsMutation(queryClient, { newsId: id }).catch(() => {
              message.warning("Withdrawn. Refresh the newsroom if needed.");
            });
            goBack();
          } catch (error) {
            if (toDashboardApiError(error).kind === "conflict") setConflictId(id);
            throw error;
          } finally {
            isSubmittingRef.current = false;
          }
        }}
        submitError={withdrawal.error ?? review.error ?? updateNews.error}
        onBack={goBack}
        onCancel={goBack}
        onSubmit={handleSubmit}
      />
      <NewsPublicationHistory id={id} revisionVersion={newsData.revisionVersion} reviewState={newsData.reviewState} onPreview={openPreview} />
      {previewVersion !== null && can("news.view") ? (
        <NewsRevisionPreview key={previewVersion} id={id} version={previewVersion}
          onSelectVersion={selectPreviewVersion} onClose={closePreview} />
      ) : null}
    </div>
  );
}

function NewsNotFoundState({
  message,
  returnPath,
}: {
  message: string;
  returnPath: string;
}) {
  return (
    <div className="grid gap-4">
      <Alert
        type="warning"
        showIcon
        message="News not found"
        description={message}
      />
      <Link to={returnPath}>
        <Button
          variant="outline"
          size="lg"
          shape="round"
          className="font-sans !font-bold text-body-md !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
        >
          Back to News
        </Button>
      </Link>
    </div>
  );
}
