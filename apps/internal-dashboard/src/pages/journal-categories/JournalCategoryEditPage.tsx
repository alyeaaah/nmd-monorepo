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
import { toDashboardApiError } from "../../hooks/roles/apiError";
import {
  journalCategoriesKeys,
  refreshAfterJournalCategoryMutation,
  useJournalCategoryDetail,
  useUpdateJournalCategory,
} from "../../hooks/journal-categories";
import { JournalCategoryForm } from "./JournalCategoryForm";
import {
  toUpdateJournalCategoryRequest,
  type JournalCategoryFormValues,
} from "./journalCategoryFormSchema";
import { journalCategoryListReturnPath } from "./journalCategoryNavigation";

const { Paragraph, Title } = Typography;

export function JournalCategoryEditPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const returnPath = journalCategoryListReturnPath(searchParams);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const category = useJournalCategoryDetail(id);
  const updateCategory = useUpdateJournalCategory(id ?? "0");
  const isSubmittingRef = useRef(false);
  const apiError = category.error ? toDashboardApiError(category.error) : null;
  const goBack = () => navigate(returnPath);

  if (!id) {
    return (
      <JournalCategoryNotFoundState
        message="The category URL is missing an id."
        returnPath={returnPath}
      />
    );
  }

  if (category.isLoading) {
    return (
      <div className="route-loader !min-h-[320px]">
        <Spin size="large" />
      </div>
    );
  }

  if (apiError?.kind === "notFound") {
    return (
      <JournalCategoryNotFoundState
        message="The requested category was not found."
        returnPath={returnPath}
      />
    );
  }

  if (category.isError) {
    return (
      <Alert
        type="error"
        showIcon
        message={apiError?.message ?? "Unable to load this category."}
      />
    );
  }

  if (!category.data) {
    return (
      <JournalCategoryNotFoundState
        message="The requested category was not found."
        returnPath={returnPath}
      />
    );
  }

  const categoryData = category.data.data;

  const handleSubmit = async (values: JournalCategoryFormValues) => {
    if (!id || isSubmittingRef.current) return;
    isSubmittingRef.current = true;

    try {
      const response = await updateCategory.mutateAsync(
        toUpdateJournalCategoryRequest(values),
      );
      queryClient.setQueryData(journalCategoriesKeys.detail(id), response);
      message.success(`${response.data.name} updated.`);
      void refreshAfterJournalCategoryMutation(queryClient, {
        categoryId: id,
      }).catch(() => {
        message.warning(
          "Category updated. Refresh if the changes are not visible yet.",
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
        mode="edit"
        title="Edit Category"
        initialCategory={categoryData}
        returnPath={returnPath}
        isSubmitting={updateCategory.isLoading}
        submitError={updateCategory.error}
        onBack={goBack}
        onCancel={goBack}
        onSubmit={handleSubmit}
      />
    </div>
  );
}

function JournalCategoryNotFoundState({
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
        message="Category not found"
        description={message}
      />
      <Link to={returnPath}>
        <Button
          variant="primary"
          size="lg"
          shape="round"
          className="font-sans !font-bold text-body-md !px-4 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
        >
          Back to journal categories
        </Button>
      </Link>
    </div>
  );
}
