import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import {
  ArrowRightOutlined,
  RobotOutlined,
  TeamOutlined,
  UserOutlined,
} from "@ant-design/icons";
import LayoutWrapper from "@/components/LayoutWrapper";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { IMAGES } from "@/utils/constants";

export const metadata: Metadata = {
  title: "HCP Access | Dexa Nigeria",
  description:
    "Access professional healthcare resources for verified healthcare professionals in Nigeria.",
};

const kicker =
  "m-0 mb-5 inline-flex items-center gap-4 font-[poppins] text-caption font-semibold uppercase text-white/70 before:block before:h-px before:w-10 before:bg-white/55";
const h1 = "text-heading-2 font-bold text-white";
const h2 = "text-heading-3 font-semibold text-brand-500";
const paragraph =
  "m-0 text-[14px] font-normal leading-5 tracking-[0.15px] text-gray-captionGray";
const primaryPill = "ds-btn ds-btn-lg ds-btn-primary max-md:w-full";
const navyPill = "ds-btn ds-btn-lg ds-btn-navy";

function SectionHeader({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div className="text-center">
      <p className="text-caption font-medium uppercase mb-4 tracking-[0.4px] text-[#c8322b]">
        {eyebrow}
      </p>
      <h2 className="m-0 text-heading-3 font-semibold text-[#07315f]">
        {title}
      </h2>
    </div>
  );
}

const hcpFeatures = [
  {
    icon: <TeamOutlined />,
    title: "Spaces",
    body: "Join professional communities and follow posts shared by Dexa and your peers.",
  },
  {
    icon: <RobotOutlined />,
    title: "Dexan AI",
    body: "Ask the AI assistant about products and therapy areas, any time.",
  },
  {
    icon: <UserOutlined />,
    title: "Verified profile",
    body: "One verified professional profile unlocks every HCP resource on the portal.",
  },
];

export default function HcpAccessPage() {
  return (
    <div className="overflow-hidden bg-white">
      <section className="relative min-h-[515px] overflow-hidden bg-[#0b2245] text-white">
        <div className="absolute inset-y-0 right-0 w-[56%] max-lg:w-full">
          <img
            src={IMAGES.researchers}
            alt="Researchers reviewing clinical evidence"
            className="h-full w-full object-cover"
          />
        </div>
        <div className="absolute inset-0 bg-[linear-gradient(90deg,#414c79_0%,rgba(19,31,72,0.94)_36%,rgba(19,31,72,0.68)_64%,rgba(19,31,72,0.16)_100%)]" />
        <LayoutWrapper className="relative z-[1] py-[82px] max-md:py-16">
          <div className="w-[50%] max-lg:w-[60%] max-md:w-full">
            <p className={kicker}>Healthcare Professionals</p>
            <h1 className={h1}>
              Access for healthcare professionals in Nigeria.
            </h1>
            <p className="mt-6 text-body-md text-white/75">
              Some product information is intended only for healthcare
              professionals. Access is granted after Dexa verifies your
              professional registration - it is never granted automatically on
              sign-up.
            </p>
            <Link className={`${primaryPill} mt-10`} href="/auth/login?next=/">
              Sign In Or Create Account <ArrowRightOutlined />
            </Link>
          </div>
        </LayoutWrapper>
      </section>

      <section className="bg-[#f3f7fb] py-[64px] pb-[78px]">
        <LayoutWrapper>
          <SectionHeader
            eyebrow="Exclusive HCP Resources"
            title="What Verified Professionals Get"
          />
          <div className="mt-9 grid grid-cols-3 gap-6 max-lg:grid-cols-2 max-md:grid-cols-1">
            {hcpFeatures.map((feature) => (
              <article
                key={feature.title}
                className="rounded-[12px] bg-white p-6 shadow-[0_18px_36px_rgba(21,49,78,0.04)]"
              >
                <span className="grid h-11 w-11 place-items-center rounded-full bg-[#eaf3ff] text-heading-6 text-[#07315f]">
                  {feature.icon}
                </span>
                <h3 className="mt-5 mb-0 text-heading-6 font-semibold text-[#07315f]">
                  {feature.title}
                </h3>
                <p className={`${paragraph} mt-3`}>{feature.body}</p>
              </article>
            ))}
          </div>
        </LayoutWrapper>
      </section>

      <section className="bg-[#fff0f0]">
        <LayoutWrapper className="grid grid-cols-[minmax(0,1fr)_420px] items-center gap-12 py-[72px] max-lg:grid-cols-1">
          <div>
            <h2 className={`${h2} max-w-[420px]`}>
              Questions about professional access?
            </h2>
            <p className={`${paragraph} mt-5`}>
              Our team can help with account and verification enquiries.
            </p>
          </div>
          <div className="grid gap-4">
            <Link className={`${navyPill} w-full`} href="/contact">
              Contact Us <ArrowRightOutlined />
            </Link>
          </div>
        </LayoutWrapper>
      </section>

      <SiteFooter />
    </div>
  );
}
