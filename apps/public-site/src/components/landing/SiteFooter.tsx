// import { IconLogo } from "@repo/ui";
import {
  FacebookOutlined,
  InstagramOutlined,
  LinkedinOutlined,
  YoutubeOutlined
} from "@ant-design/icons";
import LayoutWrapper from "@/components/LayoutWrapper";

const footerColumns = [
  {
    title: "About",
    links: ["Dexa in Nigeria", "Dexa International", "Products", "Science & Quality"]
  },
  {
    title: "Engage",
    links: ["Our Impact", "News & Insights", "HCP Access", "Contact"]
  },
  {
    title: "Safety",
    links: ["Safety overview", "Report a side effect", "Product quality issue", "Medical information"]
  },
  {
    title: "Legal",
    links: ["Privacy Notice", "Cookie Notice", "Terms of Use", "Accessibility"]
  }
];

const contactItems = [
  ["Email", "Get in touch"],
  ["General information", "info@dexagroup.com"],
  ["Government and media relations", "corporate.communications@dexagroup.com"],
  ["HR and recruitment", "recruitment.corporate@dexagroup.com"],
  ["International partnership", "partnership@dexagroup.com"]
];

export function SiteFooter() {
  return (
    <footer className="relative bg-[#811814] text-white/70">
      <LayoutWrapper className="grid grid-cols-[minmax(260px,0.78fr)_minmax(0,1.22fr)] gap-[90px] py-[78px] pb-14 max-[1080px]:grid-cols-1">
        <div className="min-w-0">
          {/* <IconLogo className="w-24 brightness-0 invert" alt="GDM Nigeria" /> */}
          <p className="mt-5 max-w-[300px] font-[inter]">Dexa in Nigeria delivers quality-assured medicines, backed by Dexa Group's expertise.</p>
          <div className="mt-9 grid gap-3.5">
            {contactItems.map(([label, value], i) => (
              <div key={`${label}-${value}`}>
                <span className="text-[12px] font-[poppins] font-medium tracking-[0.4px] uppercase text-white/45">{label}</span>
                {i !== 0 ? (
                  <a href={`mailto:${value}`} className="mt-1 text-body-md block text-gray-whiteText no-underline">
                    {value}
                  </a>
                ) : (
                  <strong className="mt-1 text-heading-6 block text-gray-whiteText font-semibold font-[raleway] no-underline">{value}</strong>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-4 gap-9 max-[1080px]:mt-11 max-[1080px]:grid-cols-2 max-[720px]:grid-cols-1 max-[720px]:gap-6">
          {footerColumns.map((column) => (
            <div key={column.title}>
              <h3 className="text-[13px] font-[manrope] uppercase text-white/45 tracking-[1.56px] font-semibold">{column.title}</h3>
              {column.links.map((link) => (
                <a className="mt-3 block text-sm font-[inter] text-white/80" key={link} href="#contact">
                  {link}
                </a>
              ))}
            </div>
          ))}

          <div className="mt-10">
            <h3 className="text-[12px] font-[poppins] font-[500] uppercase text-white/45">Connect with us</h3>
            <strong className="mt-1 block text-heading-6 font-[raleway] font-semibold text-white">Stay connected</strong>
            <p className="mt-3 text-[16px] font-base text-white/50">Stay connected with us and be part of our mission to promote health.</p>
            <div className="mt-5 flex gap-3.5" aria-label="Social links">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-white/10 text-white" aria-label="LinkedIn">
                <LinkedinOutlined />
              </span>
              <span className="grid h-9 w-9 place-items-center rounded-full bg-white/10 text-white" aria-label="Instagram">
                <InstagramOutlined />
              </span>
              <span className="grid h-9 w-9 place-items-center rounded-full bg-white/10 text-white" aria-label="Facebook">
                <FacebookOutlined />
              </span>
              <span className="grid h-9 w-9 place-items-center rounded-full bg-white/10 text-white" aria-label="YouTube">
                <YoutubeOutlined />
              </span>
            </div>
          </div>

          <div className="mt-10">
            <h3 className="text-[12px] font-[poppins] font-[500] uppercase text-white/45">Phone</h3>
            <strong className="mt-1 block text-heading-6 font-[raleway] font-semibold text-white">Call us</strong>
            <p className="mt-3 text-[16px] font-base text-white/90">+62 21 7454-111</p>
          </div>
        </div>

        <div className="col-span-full mt-[76px] grid grid-cols-2 gap-12 border-t border-white/10 pt-7 max-[720px]:grid-cols-1">
          <span className="text-[13px] font-[inter] text-white/55">© 2026 Dexa. Part of Dexa Group, an Indonesian pharmaceutical group.</span>
          <span className="text-[13px] font-[inter] text-white/55">Corporate information only. This website does not provide medical advice and is not an emergency channel.</span>
        </div>
      </LayoutWrapper>
      <button
        className="ds-btn ds-btn-md ds-btn-primary fixed bottom-6 right-8 z-20 shadow-[0_14px_34px_rgba(67,9,9,0.28)] max-[720px]:bottom-[18px] max-[720px]:right-[18px]"
        type="button"
      >
        Ask Dexa
      </button>
    </footer>
  );
}
