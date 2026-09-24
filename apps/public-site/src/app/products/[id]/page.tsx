import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ExperimentOutlined,
  HeartOutlined,
  InfoCircleOutlined,
  MedicineBoxOutlined,
  SafetyCertificateOutlined,
  ToolOutlined
} from "@ant-design/icons";
import { PlaceholderImage } from "@repo/ui/placeholder-image";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { getProductById, products } from "@/data/products";

type ProductDetailPageProps = {
  params: { id: string };
};

export function generateStaticParams() {
  return products.map((product) => ({ id: product.id }));
}

export function generateMetadata({ params }: ProductDetailPageProps): Metadata {
  const product = getProductById(params.id);

  if (!product) {
    return {
      title: "Product Not Found | Dexa Nigeria"
    };
  }

  return {
    title: `${product.name} | Dexa Nigeria`,
    description: product.indication
  };
}

const pageWidth = "mx-auto w-[min(calc(100%_-_56px),1180px)] max-[720px]:w-[min(calc(100%_-_40px),1180px)]";
const labelClass = "m-0 mb-2 text-[15px] font-semibold text-[#c8322b]";
const bodyClass = "m-0 text-[14px] font-semibold leading-normal text-[#333b45]";

const warningIcons = [ExperimentOutlined, ToolOutlined, HeartOutlined, SafetyCertificateOutlined];

export default function ProductDetailPage({ params }: ProductDetailPageProps) {
  const product = getProductById(params.id);

  if (!product) notFound();

  return (
    <div className="overflow-hidden bg-white">
      <main className={`${pageWidth} py-10 pb-[72px]`}>
        <nav className="mb-9 flex flex-wrap items-center gap-2 text-[12px] font-bold text-[#8b9bb0]">
          <Link href="/">Home</Link>
          <span>/</span>
          <Link href="/products">Products</Link>
          <span>/</span>
          <span className="text-[#c8322b]">{product.name}</span>
        </nav>

        <section className="grid grid-cols-[minmax(340px,0.82fr)_minmax(0,1.18fr)] gap-10 max-[980px]:grid-cols-1">
          <div>
            <div className="grid min-h-[360px] place-items-center rounded-[14px] bg-[#f4f9fc] p-8">
              <PlaceholderImage label={product.name} variant="product" />
            </div>
            <div className="mt-5 flex justify-center gap-4">
              {[product.name, `${product.name} pack`].map((label, index) => (
                <button
                  className={`grid h-[54px] w-[54px] place-items-center rounded-lg border bg-white p-2 ${
                    index === 0 ? "border-[#c8322b]" : "border-[#dfe7ee]"
                  }`}
                  key={label}
                  type="button"
                >
                  <span className="sr-only">{label}</span>
                  <span className="h-5 w-7 rounded-sm bg-[#dbece7]" />
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="inline-flex rounded-full border border-[#07315f] px-3 py-1 text-[11px] font-black text-[#07315f]">
              {product.category}
            </span>
            <h1 className="m-0 mt-4 font-display text-[clamp(42px,5vw,64px)] font-extrabold leading-tight text-[#202020]">
              {product.name}
            </h1>
            <p className="mt-4 flex items-center gap-2 text-[24px] font-semibold text-[#a52825]">
              <MedicineBoxOutlined /> {product.form}
            </p>

            <section className="mt-8 rounded-[14px] bg-[#fff5f5] p-6">
              <h2 className={labelClass}>Indication</h2>
              <p className={bodyClass}>{product.indication}</p>
            </section>

            <div className="mt-8 grid gap-7">
              <section>
                <h2 className={labelClass}>Composition</h2>
                <ul className="m-0 list-disc pl-6 text-[14px] font-semibold leading-normal text-[#333b45]">
                  {product.composition.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </section>
              <section>
                <h2 className={labelClass}>Package</h2>
                <p className={bodyClass}>{product.package}</p>
              </section>
              <section>
                <h2 className={labelClass}>ATC Classification</h2>
                <p className={bodyClass}>{product.atcClassification}</p>
              </section>
            </div>
          </div>
        </section>

        <section className="mt-10">
          <h2 className={labelClass}>Dosage</h2>
          <p className="mb-3 mt-0 text-[12px] font-semibold italic text-[#c8322b]">
            * For detailed product information, see package insert.
          </p>
          <div className="grid grid-cols-3 gap-5 max-[900px]:grid-cols-1">
            {product.dosages.map((dosage) => (
              <article className="rounded-[12px] bg-[#effbf5] p-6" key={dosage.title}>
                <h3 className="m-0 mb-3 text-[14px] font-black text-[#00895e]">{dosage.title}</h3>
                <p className={bodyClass}>{dosage.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-14">
          <h2 className={labelClass}>Warning</h2>
          <div className="grid grid-cols-2 gap-5 max-[900px]:grid-cols-1">
            {product.warnings.map((warning, index) => {
              const Icon = warningIcons[index % warningIcons.length];
              const isDanger = warning.status === "Not Recommended";

              return (
                <article className="grid grid-cols-[42px_minmax(0,1fr)] gap-4 rounded-[12px] border border-[#15314e1c] bg-white p-5" key={warning.title}>
                  <div className="grid h-10 w-10 place-items-center rounded-full bg-[#eaf3ff] text-lg text-[#07315f]">
                    <Icon />
                  </div>
                  <div>
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <h3 className="m-0 text-[15px] font-black text-[#243548]">{warning.title}</h3>
                      <span className={`rounded-full px-2 py-1 text-[9px] font-black uppercase ${isDanger ? "bg-[#ffe4e2] text-[#c8322b]" : "bg-[#fff3c9] text-[#8a6200]"}`}>
                        {warning.status}
                      </span>
                    </div>
                    <p className="m-0 text-[13px] font-semibold leading-normal text-[#617186]">{warning.body}</p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <section className="mt-12 rounded-[14px] bg-[#f4f8fb] p-5 text-[13px] font-semibold leading-normal text-[#526376]">
          <InfoCircleOutlined className="mr-2 text-[#c8322b]" />
          Product information is provided for identification and general reference only.
          Always follow approved local labelling and consult a healthcare professional
          for medical advice.
        </section>

        <div className="mt-8">
          <Link className="ds-btn ds-btn-md ds-btn-outline" href="/products">
            Back To Products
          </Link>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
