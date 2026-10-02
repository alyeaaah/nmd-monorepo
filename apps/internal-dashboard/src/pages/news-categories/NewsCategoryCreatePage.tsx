import { useQueryClient } from "@tanstack/react-query";
import { Typography, message } from "antd";
import { useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  refreshAfterNewsCategoryMutation,
  useCreateNewsCategory,
} from "../../hooks/news-categories";
import { NewsCategoryForm } from "./NewsCategoryForm";
import {
  toCreateNewsCategoryRequest,
  type NewsCategoryFormValues,
} from "./newsCategoryFormSchema";
import { newsCategoryListReturnPath } from "./newsCategoryNavigation";

const { Paragraph, Title } = Typography;

export function NewsCategoryCreatePage() {
  const [searchParams] = useSearchParams();
  const returnPath = newsCategoryListReturnPath(searchParams);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const createCategory = useCreateNewsCategory();
  const isSubmittingRef = useRef(false);

  const goBack = () => navigate(returnPath);

  const handleSubmit = async (values: NewsCategoryFormValues) => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;

    try {
      const response = await createCategory.mutateAsync(
        toCreateNewsCategoryRequest(values),
      );
      message.success(`${response.data.name} created.`);
      void refreshAfterNewsCategoryMutation(queryClient, {
        categoryId: response.data.id,
      }).catch(() => {
        message.warning(
          "Category created. Refresh the list if the new category is not visible yet.",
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
          News &amp; Insight Categories
        </Title>
        <Paragraph className="!mb-0 text-slate-500">
          Manage categories for news and insights.
        </Paragraph>
      </div>

      <NewsCategoryForm
        mode="create"
        title="Add Category"
        returnPath={returnPath}
        isSubmitting={createCategory.isLoading}
        submitError={createCategory.error}
        onBack={goBack}
        onCancel={goBack}
        onSubmit={handleSubmit}
      />
    </div>
  );
}
