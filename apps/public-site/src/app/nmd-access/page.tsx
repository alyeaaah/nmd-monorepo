import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRightOutlined, UserOutlined } from "@ant-design/icons";
import LayoutWrapper from "@/components/LayoutWrapper";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { IMAGES } from "@/utils/constants";

export const metadata: Metadata = {
  title: "NMD Access | Dexa Nigeria",
  description: "Professional access for verified healthcare professionals in Nigeria.",
};

export default function HcpAccessPage() {
  return (
    <div className="overflow-hidden bg-white">
      <section className="relative min-h-[515px] overflow-hidden bg-navy-900 text-white">
        <div className="absolute inset-y-0 right-0 w-[56%] max-lg:w-full">
          <img src={IMAGES.researchers} alt="Researchers reviewing clinical evidence" className="h-full w-full object-cover" />
        </div>
        <div className="absolute inset-0 bg-gradient-to-r from-navy-900/95 via-navy-800/80 to-transparent" />
        <LayoutWrapper className="relative z-[1] py-[82px] max-md:py-16">
          <div className="w-[50%] max-lg:w-[60%] max-md:w-full">
            <p className="mb-5 text-caption font-semibold uppercase text-white/70">Healthcare professionals</p>
            <h1 className="text-heading-2 font-bold text-white">Professional access in Nigeria.</h1>
            <p className="mt-6 text-body-md text-white/75">Create a verified professional profile to access information intended for healthcare professionals. Access is granted after Dexa verifies your professional registration.</p>
            <Link className="ds-btn ds-btn-lg ds-btn-primary mt-10 max-md:w-full" href="/auth/login?next=/">Sign In Or Create Account <ArrowRightOutlined /></Link>
          </div>
        </LayoutWrapper>
      </section>
      <section className="bg-navy-50 py-16">
        <LayoutWrapper>
          <article className="mx-auto max-w-2xl rounded-xl bg-white p-8 shadow-sm">
            <span className="grid h-11 w-11 place-items-center rounded-full bg-[#eaf3ff] text-heading-6 text-navy-500"><UserOutlined /></span>
            <h2 className="mt-5 text-heading-4 font-semibold text-navy-500">Verified professional profile</h2>
            <p className="mt-3 text-body-md text-gray-captionGray">Submit your professional details for review and manage them from your profile after signing in.</p>
          </article>
        </LayoutWrapper>
      </section>
      <section className="bg-[#fff0f0] py-16">
        <LayoutWrapper className="flex flex-wrap items-center justify-between gap-6">
          <div><h2 className="text-heading-3 font-semibold text-brand-500">Questions about professional access?</h2><p className="mt-4 text-body-md text-gray-captionGray">Our team can help with account and verification enquiries.</p></div>
          <Link className="ds-btn ds-btn-lg ds-btn-navy" href="/contact">Contact Us <ArrowRightOutlined /></Link>
        </LayoutWrapper>
      </section>
      <SiteFooter />
    </div>
  );
}
