import { useQueryClient } from "@tanstack/react-query";
import { Typography, message } from "antd";
import { useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  refreshAfterPremiumContentMutation,
  useCreatePremiumContent,
} from "../../hooks/premium-contents";
import {
  PremiumContentForm,
  type PremiumContentSubmitIntent,
} from "./PremiumContentForm";
import { premiumContentListReturnPath } from "./premiumContentNavigation";
import {
  toCreatePremiumContentRequest,
  type PremiumContentFormValues,
} from "./premiumContentFormSchema";

const { Paragraph, Title } = Typography;

export function PremiumContentCreatePage() {
  const [searchParams] = useSearchParams();
  const returnPath = premiumContentListReturnPath(searchParams);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const createPremiumContent = useCreatePremiumContent();
  const isSubmittingRef = useRef(false);
  const goBack = () => navigate(returnPath);

  const handleSubmit = async (
    values: PremiumContentFormValues,
    intent: PremiumContentSubmitIntent,
  ) => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;

    try {
      const response = await createPremiumContent.mutateAsync(
        toCreatePremiumContentRequest(
          values,
          intent === "publish" ? "PUBLISHED" : "DRAFT",
        ),
      );
      message.success(
        intent === "publish"
          ? "Premium content published successfully"
          : "Draft saved successfully",
      );
      void refreshAfterPremiumContentMutation(queryClient, {
        premiumContentId: response.data.id,
      }).catch(() => {
        message.warning(
          "Premium content created. Refresh the list if the new item is not visible.",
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
        mode="create"
        title="Add Premium Content"
        isSubmitting={createPremiumContent.isLoading}
        submitError={createPremiumContent.error}
        onBack={goBack}
        onCancel={goBack}
        onSubmit={handleSubmit}
      />
    </div>
  );
}
