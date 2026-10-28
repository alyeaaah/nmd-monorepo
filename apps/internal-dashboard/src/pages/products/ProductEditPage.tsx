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
  productsKeys,
  refreshAfterProductMutation,
  useProductDetail,
  usePublishProduct,
  useUpdateProduct,
} from "../../hooks/products";
import { ProductForm, type ProductSubmitIntent } from "./ProductForm";
import { productListReturnPath } from "./productNavigation";
import {
  toPublishProductRequest,
  toUpdateProductRequest,
  type ProductFormValues,
} from "./productFormSchema";

const { Paragraph, Title } = Typography;

export function ProductEditPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const returnPath = productListReturnPath(searchParams);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const product = useProductDetail(id);
  const updateProduct = useUpdateProduct(
    id ?? "00000000-0000-0000-0000-000000000000",
  );
  const publishProduct = usePublishProduct(
    id ?? "00000000-0000-0000-0000-000000000000",
  );
  const isSubmittingRef = useRef(false);
  const apiError = product.error ? toDashboardApiError(product.error) : null;
  const goBack = () => navigate(returnPath);

  if (!id) {
    return (
      <ProductNotFoundState
        message="The product URL is missing an id."
        returnPath={returnPath}
      />
    );
  }

  if (product.isLoading) {
    return (
      <div className="route-loader !min-h-[320px]">
        <Spin size="large" />
      </div>
    );
  }

  if (apiError?.kind === "notFound") {
    return (
      <ProductNotFoundState
        message="The requested product was not found."
        returnPath={returnPath}
      />
    );
  }

  if (product.isError) {
    return (
      <Alert
        type="error"
        showIcon
        message={apiError?.message ?? "Unable to load this product."}
      />
    );
  }

  if (!product.data) {
    return (
      <ProductNotFoundState
        message="The requested product was not found."
        returnPath={returnPath}
      />
    );
  }

  const productData = product.data.data;

  const handleSubmit = async (
    values: ProductFormValues,
    intent: ProductSubmitIntent,
  ) => {
    if (!id || isSubmittingRef.current) return;
    isSubmittingRef.current = true;

    try {
      const response =
        intent === "publish"
          ? await publishProduct.mutateAsync(
              toPublishProductRequest(values, {
                expectedUpdatedAt: productData.updatedAt ?? undefined,
              }),
            )
          : await updateProduct.mutateAsync(
              toUpdateProductRequest(values, {
                expectedUpdatedAt: productData.updatedAt ?? undefined,
              }),
            );
      queryClient.setQueryData(productsKeys.detail(id), response);
      message.success(
        intent === "publish"
          ? `${response.data.name} published.`
          : `${response.data.name} updated.`,
      );
      void refreshAfterProductMutation(queryClient, { productId: id }).catch(
        () => {
          message.warning(
            "Product saved. Refresh if the changes are not visible yet.",
          );
        },
      );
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
        mode="edit"
        title="Edit Product"
        initialProduct={productData}
        isSubmitting={updateProduct.isLoading}
        isPublishing={publishProduct.isLoading}
        submitError={updateProduct.error ?? publishProduct.error}
        onBack={goBack}
        onCancel={goBack}
        onSubmit={handleSubmit}
      />
    </div>
  );
}

function ProductNotFoundState({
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
        message="Product not found"
        description={message}
      />
      <Link to={returnPath}>
        <Button
          variant="outline"
          size="lg"
          shape="round"
          className="font-sans !font-bold text-body-md !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
        >
          Back to Products
        </Button>
      </Link>
    </div>
  );
}
