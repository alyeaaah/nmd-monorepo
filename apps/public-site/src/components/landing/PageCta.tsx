import { ArrowRightOutlined } from "@ant-design/icons";
import LayoutWrapper from "@/components/LayoutWrapper";

type PageCtaProps = {
  title: string;
  body: string;
};

const primaryPill = "ds-btn ds-btn-md ds-btn-primary max-[720px]:w-full";
const outlinePill = "ds-btn ds-btn-md ds-btn-outline max-[720px]:w-full";

export function PageCta({ title, body }: PageCtaProps) {
  return (
    <section className="border-t border-[#c8322b33]" id="contact">
      <LayoutWrapper className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-12 py-[62px] max-[1080px]:grid-cols-1">
        <div className="col-span-1 max-w-[520px] max-[720px]:max-w-full">
          <h2 className={`text-heading-3 font-semibold text-brand-500 mt-2`}>{title}</h2>
          <p className={'text-body-md text-gray-bodyText mt-4'}>
            {body}
          </p>
        </div>
        <div className="flex flex-wrap justify-end gap-4 max-[1080px]:justify-start max-[720px]:grid">
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-4 ">
              <a className={`${primaryPill} min-[720px]:px-12`} href="/products">
                View Products <ArrowRightOutlined />
              </a>
              <a className={outlinePill} href="/contact">
                Get In Touch
              </a>
            </div>
            <a className="inline-flex justify-start text-body-md font-[raleway] font-bold text-brand-500" href="#safety">
              Report A Safety Concern &nbsp;<ArrowRightOutlined />
            </a>
          </div>
        </div>
      </LayoutWrapper>
    </section>
  );
}
