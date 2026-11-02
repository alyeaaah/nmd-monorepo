import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ProductDto } from "@repo/shared-schema/v1";
import {
  ExperimentOutlined,
  HeartOutlined,
  InfoCircleOutlined,
  MedicineBoxOutlined,
  SafetyCertificateOutlined,
  ToolOutlined
} from "@ant-design/icons";
import { PlaceholderImage } from "@repo/ui/placeholder-image";
import LayoutWrapper from "@/components/LayoutWrapper";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { getPublicProduct, getPublicProductsPage } from "@/lib/publicApi";
import { ChevronRight } from "react-feather";

type ProductDetailPageProps = {
  params: { id: string };
};

export const revalidate = 3600;

export async function generateStaticParams() {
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
  const product = await getPublicProduct(params.id);

  if (!product) {
    return {
      title: "Product Not Found | Dexa Nigeria"
    };
  }

  return {
    title: `${product.name} | Dexa Nigeria`,
    description:
      product.indication ??
      "Product information for medicines and health products supplied by Dexa Nigeria.",
  };
}

const labelClass = "m-0 mb-2 text-[15px] font-semibold text-[#c8322b]";
const bodyClass = "m-0 text-[14px] leading-normal text-[#333b45]";

const warningIcons = [ExperimentOutlined, ToolOutlined, HeartOutlined, SafetyCertificateOutlined];

function formatDosageForm(value: ProductDto["dosageForm"]) {
  if (value === "tablet") return "Tablet";
  if (value === "syrup") return "Syrup";
  return "Dosage form not specified";
}

function formatWarningStatus(value: ProductDto["warnings"][number]["status"]) {
  if (value === "NOT_RECOMMENDED") return "Not Recommended";
  if (value === "CONSULT_DOCTOR") return "Consult Your Doctor";
  return "Consult Your Doctor";
}

function primaryImage(product: ProductDto) {
  const sortedImages = product.images.slice().sort((a, b) => {
    if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
    return a.sortOrder - b.sortOrder;
  });
  return sortedImages[0]?.imageUrl ?? null;
}

function compositionItems(product: ProductDto) {
  return (product.composition ?? "")
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export default async function ProductDetailPage({
  params,
}: ProductDetailPageProps) {
  const product = await getPublicProduct(params.id);

  if (!product) notFound();

  const category = product.category?.name ?? "Product";
  const dosageForm = formatDosageForm(product.dosageForm);
  const imageUrl = primaryImage(product);
  const composition = compositionItems(product);

  return (
    <div className="overflow-hidden bg-white">
      <main>
        <LayoutWrapper className="py-10 pb-[72px]">
          <nav className="mb-9 flex flex-wrap items-center gap-2 text-[12px] font-semibold text-[#8b9bb0]">
            <Link href="/">Home</Link>
            <span><ChevronRight className="h-4" /></span>
            <Link href="/products">Products</Link>
            <span><ChevronRight className="h-4" /></span>
            <span className="text-[#c8322b]">{product.name}</span>
          </nav>

          <section className="grid grid-cols-[minmax(340px,0.82fr)_minmax(0,1.18fr)] gap-10 max-lg:grid-cols-1">
            <div>
              <div className="grid min-h-[360px] place-items-center rounded-[14px] bg-[#f4f9fc] p-8">
                {imageUrl ? (
                  <img
                    src={imageUrl}
                    alt={product.name}
                    className="max-h-[340px] w-full object-contain"
                  />
                ) : (
                  <PlaceholderImage label={product.name} variant="product" />
                )}
              </div>
              {product.images.length > 1 ? (
                <div className="mt-5 flex justify-center gap-4">
                  {product.images.slice(0, 4).map((image, index) => (
                    <button
                      className={`grid h-[54px] w-[54px] place-items-center rounded-lg border bg-white p-2 ${index === 0 ? "border-[#c8322b]" : "border-[#dfe7ee]"
                        }`}
                      key={image.id}
                      type="button"
                      aria-label={`${product.name} image ${index + 1}`}
                    >
                      {image.imageUrl ? (
                        <img
                          src={image.imageUrl}
                          alt={`${product.name} image ${index + 1}`}
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <span className="h-5 w-7 rounded-sm bg-[#dbece7]" />
                      )}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            <div>
              <span className="inline-flex rounded-full border border-[#07315f] px-3 py-1 text-[11px] font-semibold text-[#07315f]">
                {category}
              </span>
              <h1 className="m-0 mt-4 font-display text-[clamp(42px,5vw,64px)] font-bold leading-tight text-[#202020]">
                {product.name}
              </h1>
              <p className="mt-4 flex items-center gap-2 text-[24px] font-semibold text-[#a52825]">
                <MedicineBoxOutlined /> {dosageForm}
              </p>

              <section className="mt-8 rounded-[14px] bg-[#fff5f5] p-6">
                <h2 className={labelClass}>Indication</h2>
                <p className={bodyClass}>
                  {product.indication ?? "Product information is available on approved label and packaging."}
                </p>
              </section>

              <div className="mt-8 grid gap-7">
                <section>
                  <h2 className={labelClass}>Composition</h2>
                  <ul className="m-0 list-disc pl-6 text-[14px] leading-normal text-[#333b45]">
                    {(composition.length > 0 ? composition : ["Refer to approved label"]).map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </section>
                <section>
                  <h2 className={labelClass}>Package</h2>
                  <p className={bodyClass}>{product.package ?? "Refer to approved label"}</p>
                </section>
                <section>
                  <h2 className={labelClass}>ATC Classification</h2>
                  <p className={bodyClass}>
                    {product.atcClassification ?? "Not specified"}
                  </p>
                </section>
              </div>
            </div>
          </section>

          <section className="mt-10">
            <h2 className={labelClass}>Dosage</h2>
            <p className="mb-3 mt-0 text-[12px] font-medium italic text-[#c8322b]">
              * For detailed product information, see package insert.
            </p>
            <div className="grid grid-cols-3 gap-5 max-lg:grid-cols-1">
              {product.dosages.map((dosage) => (
                <article className="rounded-[12px] bg-[#effbf5] p-6" key={dosage.id}>
                  <h3 className="m-0 mb-3 text-[14px] font-semibold text-[#00895e]">
                    {dosage.labelTitle ?? "Dosage"}
                  </h3>
                  <p className={bodyClass}>
                    {dosage.description ?? "Use according to package insert or healthcare professional advice."}
                  </p>
                </article>
              ))}
            </div>
          </section>

          <section className="mt-14">
            <h2 className={labelClass}>Warning</h2>
            <div className="grid grid-cols-2 gap-5 max-lg:grid-cols-1">
              {product.warnings.map((warning, index) => {
                const Icon = warningIcons[index % warningIcons.length];
                const status = formatWarningStatus(warning.status);
                const isDanger = warning.status === "NOT_RECOMMENDED";

                return (
                  <article className="grid grid-cols-[42px_minmax(0,1fr)] gap-4 rounded-[12px] border border-[#15314e1c] bg-white p-5" key={warning.id}>
                    <div className="grid h-10 w-10 place-items-center rounded-full bg-[#eaf3ff] text-lg text-[#07315f]">
                      <Icon />
                    </div>
                    <div>
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <h3 className="m-0 text-[15px] font-semibold text-[#243548]">
                          {warning.labelTitle ?? "Warning"}
                        </h3>
                        <span className={`rounded-full px-2 py-1 text-[9px] font-semibold uppercase ${isDanger ? "bg-[#ffe4e2] text-[#c8322b]" : "bg-[#fff3c9] text-[#8a6200]"}`}>
                          {status}
                        </span>
                      </div>
                      <p className="m-0 text-[13px] leading-normal text-[#617186]">
                        {warning.description ?? "Consult a healthcare professional before use."}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          <section className="mt-12 rounded-[14px] bg-[#f4f8fb] p-5 text-[13px] font-medium leading-normal text-[#526376]">
            <InfoCircleOutlined className="mr-2 text-[#c8322b]" />
            Product information is provided for identification and general reference only.
            Always follow approved local labelling and consult a healthcare professional
            for medical advice.
          </section>

          <div className="mt-8">
            <Link className="ds-btn ds-btn-md ds-btn-outline" href={product.type === "internal" ? `/products` : `/science-quality#external-products`}>
              Back To Products
            </Link>
          </div>
        </LayoutWrapper>
      </main>

      <SiteFooter />
    </div>
  );
}
