import { ArrowRightOutlined } from "@ant-design/icons";

type PageCtaProps = {
  title: string;
  body: string;
};

const primaryPill = "ds-btn ds-btn-md ds-btn-primary max-[720px]:w-full";
const outlinePill = "ds-btn ds-btn-md ds-btn-outline max-[720px]:w-full";

export function PageCta({ title, body }: PageCtaProps) {
  return (
    <section
      className="mx-auto grid w-[min(calc(100%_-_56px),1180px)] grid-cols-[minmax(0,1fr)_auto] items-center gap-12 border-t border-[#c8322b38] py-[68px] max-[1080px]:grid-cols-1 max-[720px]:w-[min(calc(100%_-_40px),1180px)]"
      id="contact"
    >
      <div>
        <h2 className="m-0 font-display text-[clamp(32px,4vw,48px)] font-extrabold leading-tight text-[#c8322b]">{title}</h2>
        <p className="m-0 mt-3.5 text-[15px] font-semibold leading-normal text-[#5c6876]">{body}</p>
      </div>
      <div className="flex max-w-[430px] flex-wrap justify-end gap-3.5 max-[1080px]:justify-start max-[720px]:grid max-[720px]:max-w-none">
        <a className={primaryPill} href="/products">
          View Products <ArrowRightOutlined />
        </a>
        <a className={outlinePill} href="mailto:info@dexagroup.com">
          Get In Touch
        </a>
        <a className="ds-btn-link basis-full justify-start" href="/#safety">
          Report A Safety Concern <ArrowRightOutlined />
        </a>
      </div>
    </section>
  );
}
