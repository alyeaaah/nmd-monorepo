import type { Metadata } from "next";
import { Inter, Manrope, Poppins, Raleway } from "next/font/google";
import "@repo/ui/styles.css";
import "./globals.css";
import { Providers } from "./providers";
import { SiteNavbar } from "@/components/SiteNavbar";
import { ScrollReveal } from "@/components/ScrollReveal";
import { NavigationProgress } from "@/components/NavigationProgress";
import { SITE_NAME, SITE_URL } from "@/lib/seo";
import { getReaderRubrics } from "@/lib/readerRubrics";
import { getCatalogVisibility } from "@/lib/catalogVisibility";

// Poppins is the body font: the only family preloaded. Inter, Manrope and
// Raleway are variable fonts, so one file each covers every weight instead of
// one file per weight (was ~22 font files, now 8).
const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-poppins",
  display: "swap",
});

const raleway = Raleway({
  subsets: ["latin"],
  variable: "--font-raleway",
  display: "swap",
  preload: false,
});

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
  display: "swap",
  preload: false,
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  // Resolves relative canonical and Open Graph URLs to the public origin.
  metadataBase: SITE_URL,
  // Home's title; every other page sets "<Page name> | NMDC Feed" (TC-WEB-PUB-15).
  title: "News & Insights | NMDC Feed",
  description:
    "Read the latest news, insights, and published information on NMDC Feed.",
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
  },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [showProducts, rubrics] = await Promise.all([getCatalogVisibility(),getReaderRubrics()]);
  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={`${poppins.variable} ${raleway.variable} ${manrope.variable} ${inter.variable}`}
    >
      <head>
        {/* Apply the reader preference before parsing the body, even if React hydration is delayed. */}
        {/* eslint-disable-next-line @next/next/no-sync-scripts */}
        <script src="/theme-init.js" />
        <link
          rel="alternate"
          type="application/rss+xml"
          title={SITE_NAME}
          href="/feed.xml"
        />
        <link
          rel="icon"
          type="image/png"
          href="/favicon-96x96.png"
          sizes="96x96"
        />
        <link rel="shortcut icon" href="/favicon.ico" />
        <link
          rel="apple-touch-icon"
          sizes="180x180"
          href="/apple-touch-icon.png"
        />
        <meta name="apple-mobile-web-app-title" content="NMDC Feed" />
        <link rel="manifest" href="/site.webmanifest" />
      </head>
      <body>
        <Providers showProducts={showProducts} rubrics={rubrics ?? []}>
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[100] focus:rounded focus:bg-white focus:px-4 focus:py-3 focus:font-semibold focus:text-navy-500 focus:outline focus:outline-2 focus:outline-offset-2"
          >
            Lewati ke konten utama
          </a>
          <NavigationProgress />
          <SiteNavbar showProducts={showProducts} />
          <ScrollReveal />
          <main id="main-content" tabIndex={-1} className="scroll-mt-20">
            {children}
          </main>
        </Providers>
      </body>
    </html>
  );
}
