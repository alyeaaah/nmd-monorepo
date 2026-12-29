import type { Metadata } from "next";
import type { ReactNode } from "react";

// The page itself is a client component, so its title lives in this layout.
export const metadata: Metadata = {
  title: "Forgot Password | NMDC Feed",
  robots: { index: false, follow: true },
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
