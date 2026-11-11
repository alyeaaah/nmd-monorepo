import type { Metadata } from "next";
import { Inter, Manrope, Poppins, Raleway } from "next/font/google";
import "@repo/ui/styles.css";
import "./globals.css";
import { Providers } from "./providers";
import { SiteNavbar } from "@/components/SiteNavbar";
import { ScrollReveal } from "@/components/ScrollReveal";
import { NavigationProgress } from "@/components/NavigationProgress";
import { SITE_NAME, SITE_URL } from "@/lib/seo";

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
  // Home's title; every other page sets "<Page name> | Dexa Nigeria" (TC-WEB-PUB-15).
  title: "Trusted Medicines | Dexa Nigeria",
  description:
    "Quality-assured medicines, health products, safety information, and healthcare resources for Nigeria.",
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    locale: "en_NG",
  },
};

export default function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${poppins.variable} ${raleway.variable} ${manrope.variable} ${inter.variable}`}
    >
      <head>
        <link rel="icon" type="image/png" href="/favicon-96x96.png" sizes="96x96" />
        <link rel="shortcut icon" href="/favicon.ico" />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
        <meta name="apple-mobile-web-app-title" content="Dexa" />
        <link rel="manifest" href="/site.webmanifest" />
      </head>
      <body style={{ fontFamily: "var(--font-poppins), sans-serif" }}>
        <Providers>
          <NavigationProgress />
          <SiteNavbar />
          <ScrollReveal />
          <main>{children}</main>
        </Providers>
      </body>
    </html>
  );
}
