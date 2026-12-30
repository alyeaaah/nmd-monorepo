import { Button } from "@repo/ui/button";
import { useQueryClient } from "@tanstack/react-query";
import { Alert, Spin, Typography, message } from "antd";
import { useRef } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useAuthSession } from "../../hooks/useAuth";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import {
  newsKeys,
  refreshAfterNewsMutation,
  useNewsDetail,
  usePublishNews,
  useUpdateNews,
} from "../../hooks/news";
import { NewsForm, type NewsSubmitIntent } from "./NewsForm";
import { newsListReturnPath } from "./newsNavigation";
import {
  toPublishNewsRequest,
  toUpdateNewsRequest,
  type NewsFormValues,
} from "./newsFormSchema";

const { Paragraph, Title } = Typography;

export function NewsEditPage() {
  const { id } = useParams();
  const { can } = useAuthSession();
  const [searchParams] = useSearchParams();
  const returnPath = newsListReturnPath(searchParams);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const news = useNewsDetail(id);
  const updateNews = useUpdateNews(id ?? "0");
  const publishNews = usePublishNews(id ?? "0");
  const isSubmittingRef = useRef(false);
  const apiError = news.error ? toDashboardApiError(news.error) : null;
  const goBack = () => navigate(returnPath);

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

  if (apiError?.kind === "notFound") {
    return (
      <NewsNotFoundState
        message="The requested news item was not found."
        returnPath={returnPath}
      />
    );
  }

  if (news.isError) {
    return (
      <Alert
        type="error"
        showIcon
        message={apiError?.message ?? "Unable to load this news item."}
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
  newsData.content && (newsData.content = decodeURIComponent(newsData.content));
  const handleSubmit = async (
    values: NewsFormValues,
    intent: NewsSubmitIntent,
  ) => {
    if (!id || isSubmittingRef.current) return;
    isSubmittingRef.current = true;

    try {
      const response =
        intent === "publish"
          ? await publishNews.mutateAsync(
              toPublishNewsRequest(values, {
                expectedUpdatedAt: newsData.updatedAt ?? undefined,
              }),
            )
          : await updateNews.mutateAsync(
              newsData.publicationStatus === "PUBLISHED"
                ? { publicationStatus: "DRAFT", expectedUpdatedAt: newsData.updatedAt }
                : toUpdateNewsRequest(values, {
                expectedUpdatedAt: newsData.updatedAt ?? undefined,
              }),
            );
      queryClient.setQueryData(newsKeys.detail(id), response);
      message.success(
        intent === "publish"
          ? `${response.data.title} published.`
          : `${response.data.title} updated.`,
      );
      void refreshAfterNewsMutation(queryClient, { newsId: id }).catch(() => {
        message.warning(
          "News saved. Refresh if the changes are not visible yet.",
        );
      });
      goBack();
    } catch (error) {
      isSubmittingRef.current = false;
      throw error;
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

      <NewsForm
        mode="edit"
        title="Edit News & Insight"
        initialNews={newsData}
        isSubmitting={updateNews.isLoading}
        canWithdraw={can("news.publish")}
        submitError={updateNews.error ?? publishNews.error}
        onBack={goBack}
        onCancel={goBack}
        onSubmit={handleSubmit}
      />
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
