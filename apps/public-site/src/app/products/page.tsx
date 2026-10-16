import type { Metadata } from "next";
import Link from "next/link";
import type {
  ProductCategoryDto,
  ProductListItemDto,
} from "@repo/shared-schema/v1";
import {
  ArrowLeftOutlined,
  ArrowRightOutlined,
  InfoCircleOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import { ProductCard } from "@repo/ui/product-card";
import LayoutWrapper from "@/components/LayoutWrapper";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { clientEnv } from "@/config/env";
import { IMAGES } from "@/utils/constants";

export const metadata: Metadata = {
  title: "Products | Dexa Nigeria",
  description: "Explore medicines and health products supplied to the Nigerian market by Dexa."
};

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

type ProductListResponse = {
  data: ProductListItemDto[];
  meta: {
    page: number;
    pageSize: number;
    total: number;
  };
};

type CategoryListResponse = {
  data: ProductCategoryDto[];
  meta: {
    page: number;
    pageSize: number;
    total: number;
  };
};

function normalizedPage(value?: string) {
  const page = Number(value);
  return Number.isInteger(page) && page > 0 ? page : 1;
}

async function fetchPublicProducts(query: {
  page: number;
  q?: string;
  categoryId?: string;
}): Promise<ProductListResponse> {
  const url = new URL("/api/v1/public/products", clientEnv.API_URL);
  url.searchParams.set("page", String(query.page));
  url.searchParams.set("pageSize", String(PAGE_SIZE));
  if (query.q) url.searchParams.set("q", query.q);
  if (query.categoryId) url.searchParams.set("categoryId", query.categoryId);

  const response = await fetch(url, {
    cache: "no-store",
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    throw new Error("Unable to fetch public products");
  }

  return (await response.json()) as ProductListResponse;
}

async function fetchPublicCategories(): Promise<CategoryListResponse> {
  const url = new URL("/api/v1/public/product-categories", clientEnv.API_URL);
  url.searchParams.set("page", "1");
  url.searchParams.set("pageSize", "100");

  const response = await fetch(url, {
    cache: "no-store",
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    throw new Error("Unable to fetch public product categories");
  }

  return (await response.json()) as CategoryListResponse;
}

function productHref(product: Pick<ProductListItemDto, "id">) {
  return `/products/${product.id}`;
}

function dosageFormLabel(value: ProductListItemDto["dosageForm"]) {
  if (value === "tablet") return "Tablet";
  if (value === "syrup") return "Syrup";
  return "Product";
}

function pageHref(params: {
  page?: number;
  q?: string;
  categoryId?: string;
}) {
  const query = new URLSearchParams();
  if (params.q) query.set("q", params.q);
  if (params.categoryId) query.set("categoryId", params.categoryId);
  if (params.page && params.page > 1) query.set("page", String(params.page));
  const suffix = query.toString();
  return suffix ? `/products?${suffix}#portfolio` : "/products#portfolio";
}

function paginationPages(currentPage: number, totalPages: number) {
  const start = Math.max(1, Math.min(currentPage - 2, totalPages - 4));
  const end = Math.min(totalPages, start + 4);
  return Array.from({ length: end - start + 1 }, (_, index) => start + index);
}

export default async function ProductsPage({
  searchParams,
}: ProductsPageProps) {
  const q = searchParams?.q?.trim() || undefined;
  const categoryId = searchParams?.categoryId?.trim() || undefined;
  const page = normalizedPage(searchParams?.page);
  const [productsResponse, categoriesResponse] = await Promise.all([
    fetchPublicProducts({ page, q, categoryId }),
    fetchPublicCategories(),
  ]);
  const totalPages = Math.max(
    1,
    Math.ceil(productsResponse.meta.total / productsResponse.meta.pageSize),
  );
  const pages = paginationPages(productsResponse.meta.page, totalPages);

  return (
    <div className="overflow-hidden bg-white">
      <section data-motion="right" className="relative min-h-[515px] overflow-hidden bg-[#8f8a83] text-white">
        <div className="absolute top-0 left-0 w-full">
          <img src={IMAGES.productHero} alt="Product hero image" className="w-full h-full object-cover" />
        </div>
        <LayoutWrapper>
          <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(74,74,74,0.78)_0%,rgba(74,74,74,0.56)_42%,rgba(74,74,74,0.12)_100%)]" />
          <div className="relative z-[1] py-[82px] max-md:py-16 w-[60%] max-md:w-full">
            <p className=" m-0 mb-7 inline-flex items-center text-caption font-medium uppercase tracking-[0.4px] before:block before:h-px before:w-8 before:bg-white/80 before:mr-2">
              Products in Nigeria
            </p>
            <h1 className="m-0 text-[40px] leading-[48px] font-bold text-white sm:text-[48px] sm:leading-[58px] lg:text-heading-1">
              Medicines and health products available in Nigeria
            </h1>
            <p className="mt-7 text-body-md">
              Explore products supplied to the Nigerian market, with information presented
              responsibly and in accordance with approved local documentation.
            </p>
            <div className="mt-6 w-[80%] max-md:w-full bg-[linear-gradient(90deg,rgba(255,121,3,0.36)_0%,rgba(255,121,3,0)_103.49%)] inline-flex items-start gap-3 px-5 py-4 text-body-sm text-white">
              <InfoCircleOutlined className="mt-0.5 shrink-0" />
              <span>
                Product information on this website is general and does not replace
                approved labelling or advice from a qualified healthcare professional.
              </span>
            </div>
            <div className="mt-8 flex flex-1wrap gap-4 max-md:grid !font-semibold">
              <Link className={primaryPill + " !font-semibold"} href="#portfolio">
                Explore Our Product <ArrowRightOutlined />
              </Link>
              <Link className={secondaryPill + " !font-semibold"} href="/contact">
                Product Safety Information
              </Link>
            </div>
          </div>
        </LayoutWrapper>
      </section>

      <section data-motion="up" id="portfolio">
        <LayoutWrapper>
          <div className="py-[48px] pb-[82px]">
            <p className="m-0 mb-3 text-caption font-medium tracking-[0.4px] text-gray-darkCharcoal uppercase">Published Portfolio</p>
            <h2 className="m-0 text-heading-3 font-semibold text-brand-500">
              Our Product Category
            </h2>
            <p className="mt-7 text-body-lg text-gray-bodyText">
              Only products released for the Nigerian market appear below. Each entry is a
              specific pack presentation, kept separate so the exact pack you hold remains
              identifiable.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
              <form
                action="/products#portfolio"
                className="relative w-full max-w-[315px]"
              >
                {categoryId ? (
                  <input name="categoryId" type="hidden" value={categoryId} />
                ) : null}
                <SearchOutlined className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#8ba0b6]" />
                <input
                  className="h-10 w-full rounded-full border border-[#d9e2ea] bg-white pl-10 pr-4 text-[13px] text-[#0c2740] outline-none placeholder:text-[#8ba0b6]"
                  defaultValue={q}
                  name="q"
                  placeholder="Search product"
                />
              </form>

              <div className="flex flex-wrap justify-end gap-3">
                <Link
                  className={`min-h-10 rounded-full border px-4 py-2 text-[13.5px] font-medium ${
                    !categoryId
                      ? "border-[#061f35] bg-[#061f35] text-white"
                      : "border-[#d9e2ea] bg-white text-[#52708d]"
                  }`}
                  href={pageHref({ q })}
                >
                  All
                </Link>
                {categoriesResponse.data.map((category) => (
                  <Link
                    className={`min-h-10 rounded-full border px-4 py-2 text-[13.5px] font-medium ${
                      categoryId === category.id
                        ? "border-[#061f35] bg-[#061f35] text-white"
                        : "border-[#d9e2ea] bg-white text-[#52708d]"
                    }`}
                    href={pageHref({ q, categoryId: category.id })}
                    key={category.id}
                  >
                    {category.name}
                  </Link>
                ))}
              </div>
            </div>

            {productsResponse.data.length > 0 ? (
              <div className="mt-8 grid grid-cols-3 gap-5 max-lg:grid-cols-2 max-md:grid-cols-1">
                {productsResponse.data.map((product) => (
                  <ProductCard
                    category={product.category?.name ?? "Product"}
                    form={dosageFormLabel(product.dosageForm)}
                    href={productHref(product)}
                    imageUrl={product.primaryImageUrl ?? undefined}
                    key={product.id}
                    name={product.name}
                  />
                ))}
              </div>
            ) : (
              <div className="mt-8 rounded-2xl border border-[#d9e2ea] bg-white p-8 text-center text-[#52708d]">
                No published products found.
              </div>
            )}

            {totalPages > 1 ? (
              <nav
                aria-label="Product pagination"
                className="mt-8 flex justify-center"
              >
                <div className="inline-flex items-center gap-2 rounded-lg border border-[#d9e2ea] bg-white p-2">
                  <Link
                    aria-disabled={productsResponse.meta.page <= 1}
                    className={`grid h-8 w-8 place-items-center rounded border text-[13px] ${
                      productsResponse.meta.page <= 1
                        ? "pointer-events-none border-[#edf0f4] text-[#b7c1cf]"
                        : "border-[#d9e2ea] text-[#52708d]"
                    }`}
                    href={pageHref({
                      page: productsResponse.meta.page - 1,
                      q,
                      categoryId,
                    })}
                  >
                    <ArrowLeftOutlined />
                  </Link>
                  {pages.map((candidatePage) => (
                    <Link
                      className={`grid h-8 w-8 place-items-center rounded border text-[13px] font-semibold ${
                        candidatePage === productsResponse.meta.page
                          ? "border-[#b82a24] bg-[#b82a24] text-white"
                          : "border-[#d9e2ea] text-[#52708d]"
                      }`}
                      href={pageHref({ page: candidatePage, q, categoryId })}
                      key={candidatePage}
                    >
                      {candidatePage}
                    </Link>
                  ))}
                  <Link
                    aria-disabled={productsResponse.meta.page >= totalPages}
                    className={`grid h-8 w-8 place-items-center rounded border text-[13px] ${
                      productsResponse.meta.page >= totalPages
                        ? "pointer-events-none border-[#edf0f4] text-[#b7c1cf]"
                        : "border-[#d9e2ea] text-[#52708d]"
                    }`}
                    href={pageHref({
                      page: productsResponse.meta.page + 1,
                      q,
                      categoryId,
                    })}
                  >
                    <ArrowRightOutlined />
                  </Link>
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
