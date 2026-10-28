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
import {
  premiumContentKeys,
  refreshAfterPremiumContentMutation,
  usePremiumContentDetail,
  usePublishPremiumContent,
  useUpdatePremiumContent,
} from "../../hooks/premium-contents";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import {
  PremiumContentForm,
  type PremiumContentSubmitIntent,
} from "./PremiumContentForm";
import { premiumContentListReturnPath } from "./premiumContentNavigation";
import {
  toPublishPremiumContentRequest,
  toUpdatePremiumContentRequest,
  type PremiumContentFormValues,
} from "./premiumContentFormSchema";

const { Paragraph, Title } = Typography;

export function PremiumContentEditPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const returnPath = premiumContentListReturnPath(searchParams);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const premiumContent = usePremiumContentDetail(id);
  const updatePremiumContent = useUpdatePremiumContent(id ?? "0");
  const publishPremiumContent = usePublishPremiumContent(id ?? "0");
  const isSubmittingRef = useRef(false);
  const apiError = premiumContent.error
    ? toDashboardApiError(premiumContent.error)
    : null;
  const goBack = () => navigate(returnPath);

  if (!id) {
    return (
      <PremiumContentNotFoundState
        message="The premium content URL is missing an id."
        returnPath={returnPath}
      />
    );
  }

  if (premiumContent.isLoading) {
    return (
      <div className="route-loader !min-h-[320px]">
        <Spin size="large" />
      </div>
    );
  }

  if (apiError?.kind === "notFound") {
    return (
      <PremiumContentNotFoundState
        message="The requested premium content was not found."
        returnPath={returnPath}
      />
    );
  }

  if (premiumContent.isError) {
    return (
      <Alert
        type="error"
        showIcon
        message={
          apiError?.message ?? "Unable to load this premium content item."
        }
      />
    );
  }

  if (!premiumContent.data) {
    return (
      <PremiumContentNotFoundState
        message="The requested premium content was not found."
        returnPath={returnPath}
      />
    );
  }

  const premiumContentData = premiumContent.data.data;
  if (premiumContentData.content) {
    premiumContentData.content = decodeURIComponent(premiumContentData.content);
  }

  const handleSubmit = async (
    values: PremiumContentFormValues,
    intent: PremiumContentSubmitIntent,
  ) => {
    if (!id || isSubmittingRef.current) return;
    isSubmittingRef.current = true;

    try {
      const response =
        intent === "publish"
          ? await publishPremiumContent.mutateAsync(
              toPublishPremiumContentRequest(values, {
                expectedUpdatedAt: premiumContentData.updatedAt ?? undefined,
              }),
            )
          : await updatePremiumContent.mutateAsync(
              toUpdatePremiumContentRequest(values, {
                expectedUpdatedAt: premiumContentData.updatedAt ?? undefined,
              }),
            );

      queryClient.setQueryData(premiumContentKeys.detail(id), response);
      message.success(
        intent === "publish"
          ? `${response.data.title} published.`
          : `${response.data.title} updated.`,
      );
      void refreshAfterPremiumContentMutation(queryClient, {
        premiumContentId: id,
      }).catch(() => {
        message.warning(
          "Premium content saved. Refresh if the changes are not visible yet.",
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
          Add Premium Content
        </Title>
        <Paragraph className="!mb-0 text-slate-500">
          Publish elite materials including case-study files, webinars, and
          high-definition clinical recordings.
        </Paragraph>
      </div>

      <PremiumContentForm
        mode="edit"
        title="Add Premium Content"
        initialPremiumContent={premiumContentData}
        isSubmitting={updatePremiumContent.isLoading}
        isPublishing={publishPremiumContent.isLoading}
        submitError={updatePremiumContent.error ?? publishPremiumContent.error}
        onBack={goBack}
        onCancel={goBack}
        onSubmit={handleSubmit}
      />
    </div>
  );
}

function PremiumContentNotFoundState({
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
        message="Premium content not found"
        description={message}
      />
      <Link to={returnPath}>
        <Button
          variant="outline"
          size="lg"
          shape="round"
          className="font-sans !font-bold text-body-md !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
        >
          Back to Premium Content
        </Button>
      </Link>
    </div>
  );
}
