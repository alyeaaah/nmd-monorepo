import { useQueryClient } from "@tanstack/react-query";
import { Typography, message } from "antd";
import { useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  refreshAfterJournalCategoryMutation,
  useCreateJournalCategory,
} from "../../hooks/journal-categories";
import { JournalCategoryForm } from "./JournalCategoryForm";
import {
  toCreateJournalCategoryRequest,
  type JournalCategoryFormValues,
} from "./journalCategoryFormSchema";
import { journalCategoryListReturnPath } from "./journalCategoryNavigation";

const { Paragraph, Title } = Typography;

export function JournalCategoryCreatePage() {
  const [searchParams] = useSearchParams();
  const returnPath = journalCategoryListReturnPath(searchParams);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const createCategory = useCreateJournalCategory();
  const isSubmittingRef = useRef(false);

  const goBack = () => navigate(returnPath);

  const handleSubmit = async (values: JournalCategoryFormValues) => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;

    try {
      const response = await createCategory.mutateAsync(
        toCreateJournalCategoryRequest(values),
      );
      message.success(`${response.data.name} created.`);
      void refreshAfterJournalCategoryMutation(queryClient, {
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
          Journal Categories
        </Title>
        <Paragraph className="!mb-0 text-slate-500">
          Manage categories for the journal library.
        </Paragraph>
      </div>

      <JournalCategoryForm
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
