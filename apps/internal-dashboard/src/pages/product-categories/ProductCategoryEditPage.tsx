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
  productCategoriesKeys,
  refreshAfterProductCategoryMutation,
  useProductCategoryDetail,
  useUpdateProductCategory,
} from "../../hooks/product-categories";
import { ProductCategoryForm } from "./ProductCategoryForm";
import {
  toUpdateProductCategoryRequest,
  type ProductCategoryFormValues,
} from "./productCategoryFormSchema";
import { productCategoryListReturnPath } from "./productCategoryNavigation";

const { Paragraph, Title } = Typography;

export function ProductCategoryEditPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const returnPath = productCategoryListReturnPath(searchParams);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const category = useProductCategoryDetail(id);
  const updateCategory = useUpdateProductCategory(id ?? "0");
  const isSubmittingRef = useRef(false);
  const apiError = category.error ? toDashboardApiError(category.error) : null;
  const goBack = () => navigate(returnPath);

  if (!id) {
    return (
      <ProductCategoryNotFoundState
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
      <ProductCategoryNotFoundState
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
      <ProductCategoryNotFoundState
        message="The requested category was not found."
        returnPath={returnPath}
      />
    );
  }

  const categoryData = category.data.data;

  const handleSubmit = async (values: ProductCategoryFormValues) => {
    if (!id || isSubmittingRef.current) return;
    isSubmittingRef.current = true;

    try {
      const response = await updateCategory.mutateAsync(
        toUpdateProductCategoryRequest(values),
      );
      queryClient.setQueryData(productCategoriesKeys.detail(id), response);
      message.success(`${response.data.name} updated.`);
      void refreshAfterProductCategoryMutation(queryClient, {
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
          Product Categories
        </Title>
        <Paragraph className="!mb-0 text-slate-500">
          Manage categories for product catalogue.
        </Paragraph>
      </div>

      <ProductCategoryForm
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

function ProductCategoryNotFoundState({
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
          variant="outline"
          size="lg"
          shape="round"
          className="font-sans !font-bold text-body-md !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
        >
          Back to Categories
        </Button>
      </Link>
    </div>
  );
}
