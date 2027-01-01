import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCatalogVisibility } from "@/lib/catalogVisibility";
import LayoutWrapper from "@/components/LayoutWrapper";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { getPublicProduct } from "@/lib/publicApi";
import { plainTextFromRichText, renderableRichText } from "@/lib/richText";
import { CatalogRetry } from "../_components/CatalogRetry";
import { ProductGallery } from "./_components/ProductGallery";
import { ChevronRight } from "react-feather";
import { normalizeCatalogProductId } from "@/utils/product";
import { cache } from "react";

type ProductDetailPageProps = {
  params: { id: string };
};

// The product lookup is shared by metadata and the page, including an outage.
const lookup = cache(async (id: string) => {
  try {
    return { ok: true as const, product: await getPublicProduct(id) };
  } catch {
    return { ok: false as const, product: null };
  }
});

export async function generateMetadata({
  params,
}: ProductDetailPageProps): Promise<Metadata> {
  if (!await getCatalogVisibility()) return { title: "Product catalog unavailable | NMDC Feed", robots: { index: false, follow: false } };
  const result = await lookup(params.id);
  if (!result.ok) return { title: "Product temporarily unavailable | NMDC Feed", robots: {index:false,follow:false} };
  const product = result.product;
  if (!product) {
    return {
      title: "Product Not Found | NMDC Feed", robots: {index:false,follow:false}
    };
  }

  const title = `${product.name} | NMDC Feed`;
  const description = plainTextFromRichText(product.description).slice(0, 160) || "Published general product information on NMDC Feed.";
  const canonical = `/products/${product.id}`;
  return { title, description, alternates: { canonical }, openGraph: {
    type: "website", siteName: "NMDC Feed", title, description, url: canonical,
    ...(product.primaryImageUrl ? { images: [{ url: product.primaryImageUrl, alt: product.name }] } : {}),
  } };
}

const richTextClass = "prose max-w-none overflow-x-auto break-words [&_a]:underline [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:pl-6";

export default async function ProductDetailPage({
  params,
}: ProductDetailPageProps) {
  if (!await getCatalogVisibility()) notFound();
  if (!normalizeCatalogProductId(params.id)) notFound();
  const result = await lookup(params.id);
  if (!result.ok) return <div className="bg-white"><LayoutWrapper className="py-16">
    <h1 className="text-heading-3 text-navy-500">Product temporarily unavailable</h1>
    <p role="alert" className="my-4">Product information could not be loaded. Please try again.</p>
    <div className="flex flex-wrap gap-3"><CatalogRetry className="ds-btn ds-btn-md ds-btn-primary">Retry product</CatalogRetry><a className="ds-btn ds-btn-md ds-btn-outline" href="/products">Back to products</a><a className="ds-btn ds-btn-md ds-btn-outline" href="/news">Browse news</a></div>
  </LayoutWrapper><SiteFooter /></div>;
  const product = result.product;
  if (!product) notFound();

  const category = product.category?.name ?? "Product";
  const descriptionHtml = renderableRichText(product.description);

  return (
    <div className="overflow-hidden bg-white">
        <LayoutWrapper className="py-10 pb-[72px]">
          <nav aria-label="Breadcrumb" className="mb-9 flex flex-wrap items-center gap-2 text-[12px] font-semibold text-[#8b9bb0]">
            <a href="/">Home</a>
            <span><ChevronRight aria-hidden="true" className="h-4" /></span>
            <a href="/products">Products</a>
            <span><ChevronRight aria-hidden="true" className="h-4" /></span>
            <span aria-current="page" className="text-[#c8322b] break-words min-w-0">{product.name}</span>
          </nav>

          <section className="grid grid-cols-[minmax(340px,0.82fr)_minmax(0,1.18fr)] gap-10 max-lg:grid-cols-1">
            <ProductGallery name={product.name} images={product.images} />

            <div className="min-w-0">
              <p className="inline-flex leading-none rounded-full border border-[#07315f] px-3 py-1 text-[11px] font-semibold text-[#07315f]">
                {category}
              </p>
              <h1 className="m-0 mt-4 font-display text-[clamp(42px,5vw,64px)] font-bold leading-tight break-words text-[#202020]">
                {product.name}
              </h1>
              <section className="mt-8 rounded-[14px] bg-slate-50 p-6" aria-labelledby="product-description">
                <h2 id="product-description" className="mb-3 text-lg font-semibold text-[#15314e]">Description</h2>
                {descriptionHtml ? (
                  <div className={richTextClass} dangerouslySetInnerHTML={{ __html: descriptionHtml }} />
                ) : <p>Product description is unavailable.</p>}
              </section>
            </div>
          </section>

          <div className="mt-8">
            <a className="ds-btn ds-btn-md ds-btn-outline" href="/products">
              Back To Products
            </a>
          </div>
        </LayoutWrapper>

      <SiteFooter />
    </div>
  );
}
