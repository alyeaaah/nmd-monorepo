import { ArrowRightOutlined } from "@ant-design/icons";
import { PlaceholderImage } from "./PlaceholderImage";
import { imageResizerDimension } from "../utils/image";

export type ProductCardProps = {
  name: string;
  category: string;
  form: string;
  href?: string;
  imageUrl?: string;
};

export function ProductCard({ name, category, form, href = "#contact", imageUrl }: ProductCardProps) {
  return (
    <article className="overflow-hidden rounded-lg border border-transparent bg-origin-border [background-image:linear-gradient(180deg,#FAF5F4_73.08%,#FFA9AB_100.03%),linear-gradient(90deg,#FFFFFF,#FFCACA)] [background-clip:padding-box,border-box] p-2 flex flex-col justify-between">
      <img loading="lazy" decoding="async" src={imageUrl ? imageResizerDimension(imageUrl, 300, "w") : "https://placehold.net/shape-400x400.png"} alt={name} className="w-full h-auto aspect-video object-contain mb-4" />
      <div className="p-4 bg-white/70 rounded px-4 py-3">
        <p className="text-heading-6 font-[raleway] font-[700] text-brand-500 tracking-[0.15px]">{name}</p>
        <p className="mt-1 text-body-md text-gray-captionGray">{category}</p>
        <p className="mt-1 text-body-md text-brand-600 font-semibold">
          {form}
        </p>
        <a
          className="ds-btn ds-btn-md ds-btn-primary mt-4 w-full !max-h-[36px] !text-body-sm !font-[raleway] !font-[600]"
          href={href}
        >
          View Product Information
          {/* <ArrowRightOutlined /> */}
        </a>
      </div>
    </article>
  );
}
