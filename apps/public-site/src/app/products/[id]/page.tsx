import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SHOW_PRODUCTS } from "@/lib/catalogVisibility";
import LayoutWrapper from "@/components/LayoutWrapper";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { getPublicProduct, getPublicProductsPage } from "@/lib/publicApi";
import { plainTextFromRichText, renderableRichText } from "@/lib/richText";
import { ProductGallery } from "./_components/ProductGallery";
import { ChevronRight } from "react-feather";

type ProductDetailPageProps = {
  params: { id: string };
};

export const revalidate = 3600;

export async function generateStaticParams() {
  if (!SHOW_PRODUCTS) return [];
  try {
    const latest = await getPublicProductsPage({ page: 1, pageSize: 50 });
    return latest.data.map((item) => ({ id: item.id }));
  } catch {
    return [];
  }
}

export async function generateMetadata({
  params,
}: ProductDetailPageProps): Promise<Metadata> {
  if (!SHOW_PRODUCTS) return { title: "Product catalog unavailable | NMDC Feed", robots: { index: false, follow: false } };
  const product = await getPublicProduct(params.id);

  if (!product) {
    return {
      title: "Product Not Found | NMDC Feed", robots: {index:false,follow:false}
    };
  }

  return {
    title: `${product.name} | NMDC Feed`,
    alternates: { canonical: `/products/${product.id}` },
    description:
      plainTextFromRichText(product.description) ||
      "Published general product information on NMDC Feed.",
  };
}

const richTextClass = "prose break-words [&_a]:underline [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:pl-6";

export default async function ProductDetailPage({
  params,
}: ProductDetailPageProps) {
  if (!SHOW_PRODUCTS) notFound();
  const product = await getPublicProduct(params.id);

  if (!product) notFound();

  const category = product.category?.name ?? "Product";
  const descriptionHtml = renderableRichText(product.description);

  return (
    <div className="overflow-hidden bg-white">
        <LayoutWrapper className="py-10 pb-[72px]">
          <nav className="mb-9 flex flex-wrap items-center gap-2 text-[12px] font-semibold text-[#8b9bb0]">
            <Link href="/">Home</Link>
            <span><ChevronRight className="h-4" /></span>
            <Link href="/products">Products</Link>
            <span><ChevronRight className="h-4" /></span>
            <span className="text-[#c8322b]">{product.name}</span>
          </nav>

          <section className="grid grid-cols-[minmax(340px,0.82fr)_minmax(0,1.18fr)] gap-10 max-lg:grid-cols-1">
            <ProductGallery name={product.name} images={product.images} />

            <div>
              <h2 className="inline-flex leading-none rounded-full border border-[#07315f] px-3 py-1 text-[11px] font-semibold text-[#07315f]">
                {category}
              </h2>
              <h1 className="m-0 mt-4 font-display text-[clamp(42px,5vw,64px)] font-bold leading-tight text-[#202020]">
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
            <Link className="ds-btn ds-btn-md ds-btn-outline" href="/products">
              Back To Products
            </Link>
          </div>
        </LayoutWrapper>

      <SiteFooter />
    </div>
  );
}
