"use client";

import { useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

export function AuthQueryProvider({ children }: { children: ReactNode }) {
  // One client per browser session; never a module singleton (that would be
  // shared across requests during SSR).
  const [client] = useState(() => new QueryClient());
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
