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
        <p className="m-0 text-base font-black text-[#c8322b]">{name}</p>
        <p className="mt-1 mb-0 text-xs font-bold text-[#617186]">{category}</p>
        <p className="mt-1 mb-0 text-xs font-bold text-[#617186] before:mr-1.5 before:inline-block before:h-[7px] before:w-[7px] before:rounded-full before:bg-[#e66b67] before:content-['']">
          {form}
        </p>
        <a
          className="ds-btn ds-btn-xs ds-btn-primary mt-4 w-full"
          href={href}
        >
          View Product Information <ArrowRightOutlined />
        </a>
      </div>
    </article>
  );
}
