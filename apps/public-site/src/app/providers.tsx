"use client";

import React, { createContext, useContext, useEffect } from "react";
import { ConfigProvider } from "antd";
import { AntdRegistry } from "@ant-design/nextjs-registry";
import { antdTheme } from "@repo/ui/theme";

// Site-wide providers stay minimal: antd is still needed by the shared navbar.
// React Query/Zodios only load on /auth/* (see app/auth/layout.tsx).
const CatalogVisibility = createContext(false);
export const useCatalogVisibility = () => useContext(CatalogVisibility);

export function Providers({ children, showProducts }: { children: React.ReactNode; showProducts: boolean }) {
  // A browser may restore a prior document from its back/forward cache even
  // when the server is dynamic. Refresh catalog/home snapshots before reusing
  // them, retaining the history entry and its query/filter URL.
  useEffect(() => {
    const refreshRestoredCatalog = (event: PageTransitionEvent) => {
      const path = window.location.pathname;
      if (event.persisted && (showProducts || path === "/" || path.startsWith("/products"))) window.location.reload();
    };
    window.addEventListener("pageshow", refreshRestoredCatalog);
    return () => window.removeEventListener("pageshow", refreshRestoredCatalog);
  }, [showProducts]);
  return (
    <AntdRegistry>
      <ConfigProvider theme={antdTheme}><CatalogVisibility.Provider value={showProducts}>{children}</CatalogVisibility.Provider></ConfigProvider>
    </AntdRegistry>
  );
}
