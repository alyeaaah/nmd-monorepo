export type PlaceholderImageProps = {
  label: string;
  variant?: "hero" | "product" | "wide" | "news";
};

const variantClass: Record<NonNullable<PlaceholderImageProps["variant"]>, string> = {
  hero:
    "min-h-[585px] border-0 bg-[linear-gradient(90deg,rgba(255,255,255,0),rgba(255,255,255,0.26)),linear-gradient(135deg,#bccbd1_0%,#edf3f5_40%,#d5eee7_68%,#f6f6f3_100%)] max-[720px]:min-h-[340px]",
  product: "min-h-[158px] rounded-lg border-0",
  wide: "min-h-[365px] rounded-2xl",
  news: "min-h-[180px] rounded-t-lg border-0"
};

export function PlaceholderImage({ label, variant = "wide" }: PlaceholderImageProps) {
  return (
    <div
      className={`relative grid min-h-[280px] place-items-center overflow-hidden border border-[#17304d1a] bg-[linear-gradient(135deg,rgba(255,255,255,0.7),rgba(255,255,255,0.12)),linear-gradient(135deg,#d7e7f3_0%,#eef5f9_46%,#f4d9d6_100%)] text-center text-[13px] font-black uppercase text-[#15314e8f] before:absolute before:right-[-14%] before:top-[8%] before:h-[44%] before:w-[44%] before:rounded-full before:bg-white/30 after:absolute after:bottom-[4%] after:left-[-10%] after:h-[34%] after:w-[34%] after:rounded-full after:bg-white/30 ${variantClass[variant]}`}
    >
      <span className="relative z-[1] rounded-full bg-white/60 px-4 py-3">{label}</span>
    </div>
  );
}
