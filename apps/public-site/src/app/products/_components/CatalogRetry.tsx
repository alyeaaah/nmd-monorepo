"use client";

import type { ReactNode } from "react";

/** A retry must fetch a new document even when the URL/hash is unchanged. */
export function CatalogRetry({ children, className }: { children: ReactNode; className?: string }) {
  return <button type="button" className={className} onClick={() => window.location.reload()}>{children}</button>;
}
