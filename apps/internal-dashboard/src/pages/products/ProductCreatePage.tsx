import { useQueryClient } from "@tanstack/react-query";
import { Typography, message } from "antd";
import { useNavigate, useSearchParams } from "react-router-dom";
import { refreshAfterProductMutation, useCreateProduct } from "../../hooks/products";
import { useCatalogVisibility } from "../../hooks/catalog/visibility";
import { useAuthSession } from "../../hooks/useAuth";
import { ProductForm } from "./ProductForm";
import { productListReturnPath } from "./productNavigation";
import { toCreateProductRequest, type ProductFormValues } from "./productFormSchema";

export function ProductCreatePage() {
  const [searchParams] = useSearchParams();
  const returnPath = productListReturnPath(searchParams);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const createProduct = useCreateProduct();
  const { visible } = useCatalogVisibility();
  const { can } = useAuthSession();
  const goBack = () => navigate(returnPath);
  async function handleSubmit(values: ProductFormValues) {
    const response = await createProduct.mutateAsync(toCreateProductRequest(values));
    message.success("Product draft saved.");
    void refreshAfterProductMutation(queryClient,{productId:response.data.id}).catch(()=>message.warning("Draft saved. Refresh the product list if needed."));
    navigate(can("products.update")
      ? `/products/${response.data.id}/edit?returnTo=${encodeURIComponent(returnPath)}`
      : returnPath, { replace:true });
    return response.data;
  }
  return <div className="grid gap-5">
    <Typography.Title level={2} className="!mb-0 !text-[#06396b]">Products</Typography.Title>
    <ProductForm title="Add general product" available={visible} onCancel={goBack} onSubmit={handleSubmit}/>
  </div>;
}
