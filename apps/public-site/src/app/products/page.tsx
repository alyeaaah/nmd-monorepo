import { ReaderEmptyState } from "@/components/ReaderEmptyState";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getCatalogVisibility } from "@/lib/catalogVisibility";
import { listSearchParam, SEARCH_MAX_LENGTH } from "@/lib/listParams";
import {
  ArrowLeftOutlined,
  ArrowRightOutlined,
  InfoCircleOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import { CatalogRetry } from "./_components/CatalogRetry";
import { ProductCard } from "@repo/ui/product-card";
import { Button } from "@repo/ui/button";
import LayoutWrapper from "@/components/LayoutWrapper";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { getPublicProductCategories, getPublicProductsPage } from "@/lib/publicApi";
import { IMAGES } from "@/utils/constants";
import { productHref, productPageHref as pageHref, productPageNumber, normalizeCatalogProductId } from "@/utils/product";

export async function generateMetadata({ searchParams }: ProductsPageProps): Promise<Metadata> {
  if (!await getCatalogVisibility()) return { title: "Product catalog unavailable | NMDC Feed", robots: { index: false, follow: false } };
  const page = productPageNumber(searchParams?.page);
  return {
    title: "Products | NMDC Feed",
    description: "Explore published product information on NMDC Feed.",
    alternates: { canonical: page > 1 ? `/products?page=${page}` : "/products" },
    ...(searchParams?.q !== undefined || searchParams?.categoryId !== undefined ? { robots: { index: false, follow: true } } : {}),
  };
}

const primaryPill = "ds-btn ds-btn-md ds-btn-primary max-md:w-full";
const secondaryPill = "ds-btn ds-btn-md ds-btn-white max-md:w-full";
const PAGE_SIZE = 6;

type ProductsPageProps = {
  searchParams?: {
    q?: string;
    categoryId?: string;
    page?: string;
  };
};

function paginationPages(currentPage: number, totalPages: number) {
  const start = Math.max(1, Math.min(currentPage - 2, totalPages - 4));
  const end = Math.min(totalPages, start + 4);
  return Array.from({ length: end - start + 1 }, (_, index) => start + index);
}

export default async function ProductsPage({
  searchParams,
}: ProductsPageProps) {
  if (!await getCatalogVisibility()) notFound();
  const q = listSearchParam(searchParams?.q);
  const categoryId = typeof searchParams?.categoryId === "string" ? normalizeCatalogProductId(searchParams.categoryId) ?? undefined : undefined;
  const page = productPageNumber(searchParams?.page);
  const [productsResponse, categoriesResponse] = await Promise.all([
    getPublicProductsPage({ page, pageSize: PAGE_SIZE, q, categoryId }).catch(() => null),
    getPublicProductCategories().catch(() => null),
  ]);
  const totalPages = Math.max(1, productsResponse ? Math.ceil(productsResponse.meta.total / productsResponse.meta.pageSize) : 1);
  const current = productsResponse?.meta.page ?? page;
  if (productsResponse && page > totalPages) redirect(pageHref({ page: totalPages, q, categoryId }));
  const pages = paginationPages(current, totalPages);

  return (
    <div className="overflow-hidden bg-white">
      <section data-motion="right" className="relative min-h-[515px] overflow-hidden bg-[#8f8a83] text-white">
        <div className="absolute top-0 left-0 w-full">
          <img src={IMAGES.productHero} alt="Abstract NMDC Feed illustration" className="w-full h-full object-cover" />
        </div>
        <LayoutWrapper>
          <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(74,74,74,0.78)_0%,rgba(74,74,74,0.56)_42%,rgba(74,74,74,0.12)_100%)]" />
          <div className="relative z-[1] py-[82px] max-md:py-16 w-[60%] max-md:w-full">
            <p className=" m-0 mb-7 inline-flex items-center text-caption font-medium uppercase tracking-[0.4px] before:block before:h-px before:w-8 before:bg-white/80 before:mr-2">
              Product catalog
            </p>
            <h1 className="m-0 text-[40px] leading-[48px] font-bold text-white sm:text-[48px] sm:leading-[58px] lg:text-heading-1">
              General product catalog
            </h1>
            <p className="mt-7 text-body-md">
              Browse published general product descriptions and images.
            </p>
            <div className="mt-6 w-[80%] max-md:w-full bg-[linear-gradient(90deg,rgba(255,121,3,0.36)_0%,rgba(255,121,3,0)_103.49%)] inline-flex items-start gap-3 px-5 py-4 text-body-sm text-white">
              <InfoCircleOutlined className="mt-0.5 shrink-0" />
              <span>
                Product information is for general reference. Contact the relevant provider for availability and details.
              </span>
            </div>
            <div className="mt-8 flex flex-wrap gap-4 max-md:grid !font-semibold">
              <a className={primaryPill + " !font-semibold"} href="#portfolio">
                Explore products <ArrowRightOutlined />
              </a>
              <a className={secondaryPill + " !font-semibold"} href="/contact">
                Contact us
              </a>
            </div>
          </div>
        </LayoutWrapper>
      </section>

      <section data-motion="up" id="portfolio">
        <LayoutWrapper>
          <div className="py-[48px] pb-[82px]">
            <p className="m-0 mb-3 text-caption font-medium tracking-[0.4px] text-gray-darkCharcoal uppercase">Published products</p>
            <h2 className="m-0 text-heading-3 font-semibold text-brand-500">
              Browse products
            </h2>
            <p className="mt-7 text-body-lg text-gray-bodyText">
              Browse published products by category, or search by name. Product details include general descriptions and available images.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
              <form
                action="/products#portfolio"
                className="flex w-full max-w-[420px] items-center gap-2"
              >
                {categoryId ? (
                  <input name="categoryId" type="hidden" value={categoryId} />
                ) : null}
                <label className="sr-only" htmlFor="product-search">Search products</label>
                <input
                  id="product-search"
                  className="h-10 min-w-0 flex-1 rounded-full border border-[#d9e2ea] bg-white px-4 text-[13px] text-[#0c2740] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 placeholder:text-[#8ba0b6]"
                  defaultValue={q}
                  name="q"
                  aria-label="Search products"
                  maxLength={SEARCH_MAX_LENGTH}
                  placeholder="Search products"
                />
                <Button type="submit" variant="outline" className="shrink-0" icon={<SearchOutlined aria-hidden="true" />}>Search</Button>
              </form>

              <nav aria-label="Product categories" className="flex max-w-full flex-wrap gap-3">
                <a
                  className={`min-h-10 rounded-full border px-4 py-2 text-[13.5px] font-medium ${
                    !categoryId
                      ? "border-[#061f35] bg-[#061f35] text-white"
                      : "border-[#d9e2ea] bg-white text-[#52708d]"
                  }`}
                  href={pageHref({ q })}
                  aria-current={!categoryId ? "true" : undefined}
                >
                  All
                </a>
                {categoriesResponse?.data.map((category) => (
                  <a
                    className={`min-h-10 rounded-full border px-4 py-2 text-[13.5px] font-medium ${
                      categoryId === category.id
                        ? "border-[#061f35] bg-[#061f35] text-white"
                        : "border-[#d9e2ea] bg-white text-[#52708d]"
                    }`}
                    href={pageHref({ q, categoryId: category.id })}
                    aria-current={categoryId === category.id ? "true" : undefined}
                    key={category.id}
                  >
                    {category.name}
                  </a>
                ))}
              </nav>
            </div>
            {!categoriesResponse && <p role="status" className="mt-4 rounded-lg bg-amber-50 p-4 text-navy-500">Categories are temporarily unavailable. <CatalogRetry className="underline">Retry categories</CatalogRetry>.</p>}
            {categoriesResponse && categoryId && !categoriesResponse.data.some(category => category.id === categoryId) && <p role="status" className="mt-4 text-navy-500">Selected category is not available. <a className="underline" href={pageHref({ q })}>Browse all categories</a>.</p>}

            {!productsResponse ? (
              <div role="alert" className="mt-8 rounded-2xl border border-amber-300 bg-amber-50 p-8 text-center text-navy-500">
                <p>Products are temporarily unavailable. Please try again.</p>
                <CatalogRetry className="ds-btn ds-btn-md ds-btn-outline mt-4">Retry products</CatalogRetry>
                <a className="mt-4 block underline" href="/news">Browse news</a>
              </div>
            ) : productsResponse.data.length > 0 ? (
              <div className="mt-8 grid grid-cols-3 gap-5 max-lg:grid-cols-2 max-md:grid-cols-1">
                {productsResponse.data.map((product) => (
                  <ProductCard
                    category={product.category?.name ?? "Product"}
                    href={productHref(product)}
                    imageUrl={product.primaryImageUrl ?? undefined}
                    key={product.id}
                    name={product.name}
                  />
                ))}
              </div>
            ) : (
              <ReaderEmptyState className="mt-8" title={q||categoryId?"Tidak ada hasil":"Belum ada produk"} description={q||categoryId?"Coba kata kunci lain atau hapus filter.":"Katalog hanya tampil jika ada produk publik."} action={q||categoryId?{href:pageHref({}),label:"Hapus filter"}:{href:"/news",label:"Kembali ke berita"}}/>
            )}

            {productsResponse && totalPages > 1 ? (
              <nav aria-label="Product pagination" className="mt-8 flex justify-center">
                <div className="flex flex-wrap items-center justify-center gap-2 rounded-lg border border-[#d9e2ea] bg-white p-2">
                  {current > 1 ? (
                    <a aria-label="Previous page" className="grid h-9 w-9 place-items-center rounded border border-[#d9e2ea] text-[#52708d]" href={pageHref({page: current - 1, q, categoryId})}><ArrowLeftOutlined aria-hidden="true" /></a>
                  ) : (
                    <span aria-label="Previous page" aria-disabled="true" className="grid h-9 w-9 place-items-center rounded border border-[#edf0f4] text-[#b7c1cf]"><ArrowLeftOutlined aria-hidden="true" /></span>
                  )}
                  {pages.map(candidatePage => (
                    <a aria-label={`Page ${candidatePage}`} aria-current={candidatePage === current ? "page" : undefined}
                      className={`grid h-9 w-9 place-items-center rounded border text-[13px] font-semibold ${candidatePage === current ? "border-[#b82a24] bg-[#b82a24] text-white" : "border-[#d9e2ea] text-[#52708d]"}`}
                      href={pageHref({page: candidatePage, q, categoryId})} key={candidatePage}>{candidatePage}</a>
                  ))}
                  {current < totalPages ? (
                    <a aria-label="Next page" className="grid h-9 w-9 place-items-center rounded border border-[#d9e2ea] text-[#52708d]" href={pageHref({page: current + 1, q, categoryId})}><ArrowRightOutlined aria-hidden="true" /></a>
                  ) : (
                    <span aria-label="Next page" aria-disabled="true" className="grid h-9 w-9 place-items-center rounded border border-[#edf0f4] text-[#b7c1cf]"><ArrowRightOutlined aria-hidden="true" /></span>
                  )}
                </div>
              </nav>
            ) : null}
          </div>
        </LayoutWrapper>
      </section>

      <SiteFooter />
    </div>
  );
}
