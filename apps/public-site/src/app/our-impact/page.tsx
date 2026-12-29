import type { Metadata } from "next";
import Link from "next/link";
import LayoutWrapper from "@/components/LayoutWrapper";
import { SiteFooter } from "@/components/landing/SiteFooter";

export const metadata: Metadata = {
  title: "Our purpose | NMDC Feed",
  description: "Making published information easier to discover and navigate.",
};

export default function InformationPage() {
  return (
    <div className="bg-white">
      <section className="bg-[#061f35] text-white">
        <LayoutWrapper className="py-20">
          <p className="text-caption uppercase tracking-widest text-white/70">NMDC Feed</p>
          <h1 className="m-0 text-heading-2 font-bold text-white">Our purpose</h1>
          <p className="mt-6 max-w-xl text-body-lg text-white/75">Making published information easier to discover and navigate.</p>
        </LayoutWrapper>
      </section>
      <LayoutWrapper className="grid max-w-4xl gap-8 py-16">
          <section className="grid gap-3"><h2 className="m-0 text-heading-5 font-semibold text-navy-500">Accessible reading</h2><p className="m-0 text-body-md text-gray-bodyText">Find stories by keyword or category and open them at their own public URLs.</p></section>
          <section className="grid gap-3"><h2 className="m-0 text-heading-5 font-semibold text-navy-500">Useful information</h2><p className="m-0 text-body-md text-gray-bodyText">Explore articles, the product catalog, and professional access resources.</p></section>
          <section className="grid gap-3"><h2 className="m-0 text-heading-5 font-semibold text-navy-500">Feedback</h2><p className="m-0 text-body-md text-gray-bodyText">Share suggestions about the content or viewing experience through the contact form.</p></section>
          <Link href="/contact" className="ds-btn ds-btn-md ds-btn-primary w-max">Contact NMDC Feed</Link>
      </LayoutWrapper>
      <SiteFooter />
    </div>
  );
}
