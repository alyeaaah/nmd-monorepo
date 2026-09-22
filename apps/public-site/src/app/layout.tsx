import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "./providers";
import { SiteNavbar } from "@/components/SiteNavbar";

export const metadata: Metadata = {
  title: "MyCompany — Public Site",
  description: "SSR / SEO-optimized public marketing site."
};

export default function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <Providers>
          <SiteNavbar />
          <main className="mx-auto max-w-6xl px-6 py-10">{children}</main>
        </Providers>
      </body>
    </html>
  );
}
