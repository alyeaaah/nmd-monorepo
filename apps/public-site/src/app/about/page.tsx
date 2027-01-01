import type { Metadata } from "next";
import Link from "next/link";
import LayoutWrapper from "@/components/LayoutWrapper";
import { SiteFooter } from "@/components/landing/SiteFooter";

export const metadata: Metadata = {
  title: "About NMDC Feed | NMDC Feed",
  description: "A news portal and editorial content platform.",
  alternates: { canonical: "/about" },
};

export default function InformationPage() {
  return (
    <div className="bg-white">
      <section className="bg-[#061f35] text-white">
        <LayoutWrapper className="py-20">
          <p className="text-caption uppercase tracking-widest text-white/70">NMDC Feed</p>
          <h1 className="m-0 text-heading-2 font-bold text-white">About NMDC Feed</h1>
          <p className="mt-6 max-w-xl text-body-lg text-white/75">A news portal and editorial content platform.</p>
        </LayoutWrapper>
      </section>
      <LayoutWrapper className="grid max-w-4xl gap-8 py-16">
          <section className="grid gap-3"><h2 className="m-0 text-heading-5 font-semibold text-navy-500">Discover published content</h2><p className="m-0 text-body-md text-gray-bodyText">Browse news, health insights, and published information by keyword or category. Our purpose is to make published information accessible and easy to discover, with each story available at its own public URL.</p></section>
          <section className="grid gap-3"><h2 className="m-0 text-heading-5 font-semibold text-navy-500">A dedicated editorial workflow</h2><p className="m-0 text-body-md text-gray-bodyText">Authorized editors prepare stories in NMDC CMS. Drafts and working revisions remain private until approved. Read our proposed <Link href="/about/editorial" className="underline focus-visible:outline focus-visible:outline-2">editorial standards</Link> for sourcing, corrections and independence.</p></section>
          <section className="grid gap-3"><h2 className="m-0 text-heading-5 font-semibold text-navy-500">Professional access</h2><p className="m-0 text-body-md text-gray-bodyText">Healthcare professionals can submit a profile for review and follow their verification status.</p></section>
          <section className="grid gap-3"><h2 className="m-0 text-heading-5 font-semibold text-navy-500">Reader feedback</h2><p className="m-0 text-body-md text-gray-bodyText">Share news tips, corrections or feedback through our <Link href="/contact" className="underline">contact form</Link>, or <Link href="/contact?topic=correction#contact-form" className="underline">suggest a correction</Link> about a story.</p></section>
          <Link href="/news" className="ds-btn ds-btn-md ds-btn-primary w-max">Browse news</Link>
      </LayoutWrapper>
      <SiteFooter />
    </div>
  );
}
