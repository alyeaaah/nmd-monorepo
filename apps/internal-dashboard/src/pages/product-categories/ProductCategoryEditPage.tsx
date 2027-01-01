import { Button } from "@repo/ui/button";
import { useQueryClient } from "@tanstack/react-query";
import { Alert, Spin, Typography, message } from "antd";
import { useRef } from "react";
import type { ProductCategoryDto } from "@repo/shared-schema";
import { useCatalogVisibility } from "../../hooks/catalog/visibility";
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
  return <ProductCategoryEditor key={id} id={id} />;
}

function ProductCategoryEditor({ id }: { id?: string }) {
  const [searchParams] = useSearchParams();
  const returnPath = productCategoryListReturnPath(searchParams);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { visible } = useCatalogVisibility();
  const category = useProductCategoryDetail(id);
  const latest = useRef<ProductCategoryDto>();
  if (visible && category.isSuccess && category.data.data.id === id) latest.current = category.data.data;
  const categoryData = latest.current;
  const fresh = visible && category.isSuccess && !category.isFetching && category.data?.data.id === id;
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

  if (!categoryData && !visible) return <Alert type="info" showIcon message="Catalog unavailable" description="This category cannot be opened while the catalog is hidden." />;
  if (!categoryData && category.isLoading) {
    return (
      <div className="route-loader !min-h-[320px]">
        <Spin size="large" />
      </div>
    );
  }

  if (!categoryData && apiError?.kind === "notFound") {
    return (
      <ProductCategoryNotFoundState
        message="The requested category was not found."
        returnPath={returnPath}
      />
    );
  }

  if (!categoryData && category.isError) {
    return (
      <Alert
        type="error"
        showIcon
        message={apiError?.message ?? "Unable to load this category."}
      />
    );
  }

  if (!categoryData) {
    return (
      <ProductCategoryNotFoundState
        message="The requested category was not found."
        returnPath={returnPath}
      />
    );
  }

  const handleSubmit = async (values: ProductCategoryFormValues, version: string | null) => {
    if (!id || !version || !visible || !fresh || isSubmittingRef.current) throw new Error("Review the latest saved category before submitting.");
    isSubmittingRef.current = true;

    try {
      const response = await updateCategory.mutateAsync(
        toUpdateProductCategoryRequest(values, version),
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

  const reload = async () => {
    if (!visible) return undefined;
    const result = await category.refetch();
    if (!result.isSuccess || result.data?.data.id !== id) return undefined;
    latest.current = result.data.data;
    return result.data.data;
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

      {visible && category.isError && <Alert showIcon type="warning" message="Unable to verify the latest saved category. Unsaved changes are retained." description={<Button onClick={() => void category.refetch()}>Retry</Button>} />}
      <ProductCategoryForm
        mode="edit"
        title="Edit Category"
        initialCategory={categoryData}
        available={visible}
        fresh={fresh}
        onReload={reload}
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
