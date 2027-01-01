import { Button } from "@repo/ui/button";
import { useQueryClient } from "@tanstack/react-query";
import { Alert, Spin, Typography, message } from "antd";
import { useRef } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import type { ProductDto } from "@repo/shared-schema";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import { productsKeys, refreshAfterProductMutation, useProductDetail, usePublishProduct, useUpdateProduct } from "../../hooks/products";
import { useCatalogVisibility } from "../../hooks/catalog/visibility";
import { ProductForm, type ProductSubmitIntent } from "./ProductForm";
import { productListReturnPath } from "./productNavigation";
import { toPublishProductRequest, toUpdateProductRequest, type ProductFormValues } from "./productFormSchema";

export function ProductEditPage() {
  const { id } = useParams();
  // A changed URL must not reuse a previously admitted form from another item.
  return <ProductEditor key={id} id={id}/>;
}

function ProductEditor({ id }: { id?: string }) {
  const [searchParams] = useSearchParams();
  const returnPath = productListReturnPath(searchParams);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { visible } = useCatalogVisibility();
  const product = useProductDetail(id);
  const updateProduct = useUpdateProduct(id ?? "0");
  const publishProduct = usePublishProduct(id ?? "0");
  const latest = useRef<ProductDto>();
  const goBack = () => navigate(returnPath);
  if (visible && product.isSuccess && product.data.data.id === id) latest.current = product.data.data;
  const current = latest.current;
  const error = product.error ? toDashboardApiError(product.error) : null;
  const fresh = visible && product.isSuccess && !product.isFetching && product.data?.data.id === id;
  if (!current) {
    if (!visible) return <Alert type="info" showIcon message="Catalog unavailable" description="This product cannot be opened while the catalog is hidden." />;
    if (product.isLoading) return <div className="route-loader !min-h-[320px]"><Spin size="large"/></div>;
    return <Alert type="error" showIcon message={error?.kind === "notFound" ? "Product not found" : error?.message ?? "Unable to load product"} description={<Button onClick={()=>void product.refetch()}>Retry</Button>}/>;
  }
  if (current.catalogEligible !== true) {
    return <div className="grid gap-4">
      <Alert type="warning" showIcon message="Historical product is read-only" description="This record is not eligible for the general catalog. Existing clinical information and image references are preserved; use a new general draft rather than converting it here."/>
      <Link to={returnPath}><Button variant="outline">Back to products</Button></Link>
    </div>;
  }
  async function save(values:ProductFormValues,intent:ProductSubmitIntent,version:string|null,baseline:ProductFormValues) {
    if (!id || !version || !visible || !fresh) throw new Error("Review the latest saved product before submitting.");
    const response=intent==="publish"
      ? await publishProduct.mutateAsync(toPublishProductRequest(values,version,baseline))
      : await updateProduct.mutateAsync(toUpdateProductRequest(values,version,baseline));
    latest.current=response.data;
    queryClient.setQueryData(productsKeys.detail(id),response);
    message.success(intent==="publish" ? "Product published." : "Product changes saved.");
    void refreshAfterProductMutation(queryClient,{productId:id}).catch(()=>message.warning("Saved. Refresh the list if needed."));
    return response.data;
  }
  async function reload() {
    if (!visible) return undefined;
    const result=await product.refetch();
    if (!result.isSuccess || result.data?.data.id !== id) return undefined;
    latest.current=result.data.data;
    return result.data.data;
  }
  return <div className="grid gap-5">
    <Typography.Title level={2} className="!mb-0 !text-[#06396b]">Products</Typography.Title>
    {visible && product.isError && <Alert showIcon type="warning" message="Unable to verify the latest saved product. Unsaved changes are retained." description={<Button onClick={()=>void product.refetch()}>Retry</Button>}/>}
    <ProductForm title="Edit general product" initialProduct={current} available={visible} fresh={fresh} onCancel={goBack} onReload={reload} onSubmit={save}/>
  </div>;
}
