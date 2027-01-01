import type { Metadata } from "next";
import Link from "next/link";
import LayoutWrapper from "@/components/LayoutWrapper";
import { SiteFooter } from "@/components/landing/SiteFooter";

export const metadata:Metadata={title:"NMDC AI Desk | NMDC Feed",description:"About the AI-assisted drafting identity at NMDC Feed.",alternates:{canonical:"/authors/nmdc-ai-desk"}};

export default function AiDeskProfile(){
  return <div className="bg-white">
    <LayoutWrapper className="grid max-w-4xl gap-4 py-12">
      <p className="m-0 text-overline text-brand-500">AI contributor profile</p>
      <h1 className="m-0 text-heading-2 font-semibold text-navy-500">NMDC AI Desk</h1>
      <p className="m-0 text-body-lg text-slate-700">NMDC AI Desk is an artificial intelligence drafting identity, not a person or an autonomous publisher.</p>
      <p className="m-0 text-body-md">AI assists with draft text from supplied reference material. Human newsroom staff verify facts, attribution, and the exact version before publication. The article's byline is separate from this AI contribution.</p>
      <Link href="/news" className="w-fit font-semibold text-navy-500 underline underline-offset-4">Browse published news</Link>
    </LayoutWrapper>
    <SiteFooter/>
  </div>;
}
