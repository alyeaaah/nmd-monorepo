import { useQueryClient } from "@tanstack/react-query";
import { Typography, message } from "antd";
import { useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  refreshAfterProductCategoryMutation,
  useCreateProductCategory,
} from "../../hooks/product-categories";
import { useCatalogVisibility } from "../../hooks/catalog/visibility";
import { ProductCategoryForm } from "./ProductCategoryForm";
import {
  toCreateProductCategoryRequest,
  type ProductCategoryFormValues,
} from "./productCategoryFormSchema";
import { productCategoryListReturnPath } from "./productCategoryNavigation";

const { Paragraph, Title } = Typography;

export function ProductCategoryCreatePage() {
  const [searchParams] = useSearchParams();
  const returnPath = productCategoryListReturnPath(searchParams);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { visible } = useCatalogVisibility();
  const createCategory = useCreateProductCategory();
  const isSubmittingRef = useRef(false);

  const goBack = () => navigate(returnPath);

  const handleSubmit = async (values: ProductCategoryFormValues) => {
    if (!visible || isSubmittingRef.current) return;
    isSubmittingRef.current = true;

    try {
      const response = await createCategory.mutateAsync(
        toCreateProductCategoryRequest(values),
      );
      message.success(`${response.data.name} created.`);
      void refreshAfterProductCategoryMutation(queryClient, {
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
          Product Categories
        </Title>
        <Paragraph className="!mb-0 text-slate-500">
          Manage categories for product catalogue.
        </Paragraph>
      </div>

      <ProductCategoryForm
        mode="create"
        title="Add Category"
        available={visible}
        isSubmitting={createCategory.isLoading}
        submitError={createCategory.error}
        onBack={goBack}
        onCancel={goBack}
        onSubmit={handleSubmit}
      />
    </div>
  );
}
