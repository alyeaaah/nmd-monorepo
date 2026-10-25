"use client";

import { useEffect } from "react";

/**
 * Forwards people to the dashboard. Deliberately client-side: link-preview
 * crawlers follow HTTP 3xx and <meta http-equiv="refresh"> (losing the Open
 * Graph tags) but do not execute JavaScript. The dashboard sends signed-out
 * visitors to /auth/login?next=<this destination>.
 */
export function ShareRedirect({ href, title }: { href: string; title: string | null }) {
  useEffect(() => {
    window.location.replace(href);
  }, [href]);

  return (
    <main className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-4 text-center">
      {title && <h1 className="max-w-xl text-heading-5 font-semibold">{title}</h1>}
      <p className="text-body-sm text-gray-500">Opening the HCP portal…</p>
      <a href={href} className="text-body-sm font-semibold text-brand-500 underline">
        Continue
      </a>
    </main>
  );
}
