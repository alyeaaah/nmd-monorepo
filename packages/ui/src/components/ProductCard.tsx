import { MedicineBoxOutlined } from "@ant-design/icons";
import { PlaceholderImage } from "./PlaceholderImage";
import { imageResizerDimension } from "../utils/image";

export type ProductCardColor = "red" | "blue";

export type ProductCardProps = {
  name: string;
  category: string;
  form?: string;
  /** Dosage form icon; a generic medicine icon is shown when absent. */
  formIconUrl?: string | null;
  href?: string;
  imageUrl?: string;
  color?: ProductCardColor;
};

const colorClasses: Record<ProductCardColor, { card: string; name: string; button: string }> = {
  red: {
    card: "[background-image:linear-gradient(180deg,#FAF5F4_73.08%,#FFA9AB_100.03%),linear-gradient(90deg,#FFFFFF,#FFCACA)]",
    name: "text-brand-500",
    button: "ds-btn-primary",
  },
  blue: {
    card: "[background-image:linear-gradient(180deg,theme(colors.navy.50)_73.08%,theme(colors.navy.400)_100.03%),linear-gradient(90deg,theme(colors.navy.200),theme(colors.navy.400))]",
    name: "text-navy-500",
    button: "ds-btn-navy",
  },
};

export function ProductCard({ name, category, form, formIconUrl, href = "#contact", imageUrl, color = "red" }: ProductCardProps) {
  const colors = colorClasses[color];

  return (
    <article className={`overflow-hidden rounded-lg border border-transparent bg-origin-border ${colors.card} [background-clip:padding-box,border-box] p-2 flex flex-col justify-between`}>
      {imageUrl ? <img loading="lazy" decoding="async" referrerPolicy="no-referrer" src={imageResizerDimension(imageUrl, 300, "w")} alt={name} className="w-full h-auto aspect-video object-contain mb-4" /> : <PlaceholderImage label={name} variant="product" />}
      <div className="p-4 bg-white/70 rounded px-4 py-3">
        <p className={`text-heading-6 font-[raleway] font-[700] ${colors.name} tracking-[0.15px] break-words`}>{name}</p>
        <p className="mt-1 text-body-md text-gray-captionGray break-words">{category}</p>
        {form ? <p className="mt-1 flex items-center gap-2 text-body-md text-brand-600 font-semibold">
          {formIconUrl ? (
            <img src={formIconUrl} alt="" className="h-5 w-5 shrink-0 object-contain" />
          ) : (
            <MedicineBoxOutlined aria-hidden="true" className="shrink-0" />
          )}
          {form}
        </p> : null}
        <a
          className={`ds-btn ds-btn-md ${colors.button} mt-4 w-full !max-h-[36px] !text-body-sm !font-[raleway] !font-[600]`}
          href={href}
          aria-label={`View Product Information: ${name}`}
        >
          View Product Information
        </a>
      </div>
    </article>
  );
}
