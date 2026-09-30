import { useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Spin, Typography, message } from "antd";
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
  useUpdateProduct,
} from "../../hooks/products";
import { ProductForm } from "./ProductForm";
import { productListReturnPath } from "./productNavigation";
import {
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

  const handleSubmit = async (values: ProductFormValues) => {
    if (!id || isSubmittingRef.current) return;
    isSubmittingRef.current = true;

    try {
      const response = await updateProduct.mutateAsync(
        toUpdateProductRequest(values),
      );
      queryClient.setQueryData(productsKeys.detail(id), response);
      message.success(`${response.data.name} updated.`);
      void refreshAfterProductMutation(queryClient, { productId: id }).catch(
        () => {
          message.warning(
            "Product updated. Refresh if the changes are not visible yet.",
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
        submitError={updateProduct.error}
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
        <Button>Back to Products</Button>
      </Link>
    </div>
  );
}
