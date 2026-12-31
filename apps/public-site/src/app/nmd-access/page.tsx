import type { Metadata } from "next";
import Link from "next/link";
import LayoutWrapper from "@/components/LayoutWrapper";
import { SiteFooter } from "@/components/landing/SiteFooter";

export const metadata: Metadata = {
  title: "Professional access retired | NMDC Feed",
  description: "Professional access has been retired. Read NMDC Feed without an account.",
  robots: { index: false, follow: false },
};

export default function RetiredProfessionalAccessPage() {
  return <div className="bg-[#f4f8fb]">
    <LayoutWrapper className="min-h-[60vh] py-16">
      <div className="max-w-2xl space-y-5">
        <h1 className="text-heading-2 font-semibold text-navy-500">Professional access has been retired.</h1>
        <p>Read news on NMDC Feed without signing in. Public account registration remains available; it does not grant CMS staff privileges.</p>
        <p>Invited staff can continue to sign in using their existing account.</p>
        <div className="flex flex-wrap gap-4">
          <Link className="ds-btn ds-btn-md ds-btn-primary" href="/news">Read the news</Link>
          <Link className="ds-btn ds-btn-md ds-btn-outline" href="/auth/login">Sign in or create an account</Link>
          <Link className="underline self-center" href="/contact">Contact us</Link>
        </div>
      </div>
    </LayoutWrapper>
    <SiteFooter />
  </div>;
}
