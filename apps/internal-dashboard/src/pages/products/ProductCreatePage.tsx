import { useQueryClient } from "@tanstack/react-query";
import { Typography, message } from "antd";
import { useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  refreshAfterProductMutation,
  useCreateProduct,
} from "../../hooks/products";
import { ProductForm, type ProductSubmitIntent } from "./ProductForm";
import { productListReturnPath } from "./productNavigation";
import {
  toCreateProductRequest,
  type ProductFormValues,
} from "./productFormSchema";

const { Paragraph, Title } = Typography;

export function ProductCreatePage() {
  const [searchParams] = useSearchParams();
  const returnPath = productListReturnPath(searchParams);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const createProduct = useCreateProduct();
  const isSubmittingRef = useRef(false);
  const goBack = () => navigate(returnPath);

  const handleSubmit = async (
    values: ProductFormValues,
    intent: ProductSubmitIntent,
  ) => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;

    try {
      const response = await createProduct.mutateAsync(
        toCreateProductRequest(
          values,
          intent === "publish" ? "PUBLISHED" : "DRAFT",
        ),
      );
      message.success(
        intent === "publish"
          ? "Data Added Successfully"
          : "Draft saved successfully",
      );
      void refreshAfterProductMutation(queryClient, {
        productId: response.data.id,
      }).catch(() => {
        message.warning(
          "Product created. Refresh the list if the new product is not visible.",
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
          Products
        </Title>
        <Paragraph className="!mb-0 text-slate-500">
          Manage the product catalogue, publication state, and product details.
        </Paragraph>
      </div>

      <ProductForm
        mode="create"
        title="Add Product"
        isSubmitting={createProduct.isLoading}
        submitError={createProduct.error}
        onBack={goBack}
        onCancel={goBack}
        onSubmit={handleSubmit}
      />
    </div>
  );
}
