import { ArrowRightOutlined } from "@ant-design/icons";
import { PlaceholderImage } from "./PlaceholderImage";

export type ProductCardProps = {
  name: string;
  category: string;
  form: string;
  href?: string;
};

export function ProductCard({ name, category, form, href = "#contact" }: ProductCardProps) {
  return (
    <article className="overflow-hidden rounded-lg border border-[#c8322b24] bg-[#fff7f7] shadow-[0_18px_38px_rgba(200,50,43,0.09)]">
      <PlaceholderImage label={name} variant="product" />
      <div className="p-4">
        <p className="text-heading-6 font-[raleway] font-[700] text-brand-500">{name}</p>
        <p className="mt-1 text-body-md text-gray-captionGray">{category}</p>
        <p className="mt-1 text-body-md text-brand-600 font-semibold">
          {form}
        </p>
        <a
          className="ds-btn ds-btn-md ds-btn-primary mt-4 w-full !max-h-[36px]"
          href={href}
        >
          View Product Information
          {/* <ArrowRightOutlined /> */}
        </a>
      </div>
    </article>
  );
}
