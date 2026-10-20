import type { Metadata } from "next";
import { Inter, Manrope, Poppins, Raleway } from "next/font/google";
import "@repo/ui/styles.css";
import "./globals.css";
import { Providers } from "./providers";
import { SiteNavbar } from "@/components/SiteNavbar";
import { ScrollReveal } from "@/components/ScrollReveal";
import { NavigationProgress } from "@/components/NavigationProgress";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-poppins"
});

const raleway = Raleway({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-raleway"
});

const manrope = Manrope({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-manrope"
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-inter"
});

export const metadata: Metadata = {
  title: "Dexa Nigeria | Trusted Medicines",
  description:
    "Quality-assured medicines, health products, safety information, and healthcare resources for Nigeria."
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
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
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
