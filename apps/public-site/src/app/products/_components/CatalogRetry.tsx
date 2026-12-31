"use client";

import type { ReactNode } from "react";
import { Button } from "@repo/ui/button";

/** A retry must fetch a new document even when the URL/hash is unchanged. */
export function CatalogRetry({ children, className }: { children: ReactNode; className?: string }) {
  return <Button type="button" variant="text" size="sm" className={`!inline-flex !h-auto !min-w-0 !p-0 !text-body-sm ${className ?? ""}`} onClick={() => window.location.reload()}>{children}</Button>;
}
