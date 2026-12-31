import type { Metadata } from "next";
import Link from "next/link";
import LayoutWrapper from "@/components/LayoutWrapper";
import { SiteFooter } from "@/components/landing/SiteFooter";

export const metadata: Metadata = {
  title: "Editorial standards | NMDC Feed",
  description: "How content moves from draft to publication on NMDC Feed.",
  alternates: { canonical: "/about/editorial" },
};

export default function InformationPage() {
  return (
    <div className="bg-white">
      <section className="bg-[#061f35] text-white">
        <LayoutWrapper className="py-20">
          <p className="text-caption uppercase tracking-widest text-white/70">NMDC Feed</p>
          <h1 className="m-0 text-heading-2 font-bold text-white">Editorial standards</h1>
          <p className="mt-6 max-w-xl text-body-lg text-white/75">How content moves from draft to publication on NMDC Feed.</p>
        </LayoutWrapper>
      </section>
      <LayoutWrapper className="grid max-w-4xl gap-8 py-16">
          <section className="grid gap-3"><h2 className="m-0 text-heading-5 font-semibold text-navy-500">Draft and review</h2><p className="m-0 text-body-md text-gray-bodyText">Editors prepare stories privately with category, author, thumbnail, and body information.</p></section>
          <section className="grid gap-3"><h2 className="m-0 text-heading-5 font-semibold text-navy-500">Publish and discover</h2><p className="m-0 text-body-md text-gray-bodyText">Published stories become available in the public feed, where readers can search and filter them.</p></section>
          <section className="grid gap-3"><h2 className="m-0 text-heading-5 font-semibold text-navy-500">Responsible information</h2><p className="m-0 text-body-md text-gray-bodyText">Articles are intended for general reading, not personal medical advice. Seek advice from a qualified professional when making personal healthcare decisions.</p></section>
          <section className="grid gap-3"><h2 className="m-0 text-heading-5 font-semibold text-navy-500">Corrections and feedback</h2><p className="m-0 text-body-md text-gray-bodyText">Use the contact form to flag a correction, suggest a topic, or share feedback.</p></section>
          <Link href="/contact" className="ds-btn ds-btn-md ds-btn-primary w-max">Contact the team</Link>
      </LayoutWrapper>
      <SiteFooter />
    </div>
  );
}
