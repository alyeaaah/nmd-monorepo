"use client";

import React, { createContext, useContext } from "react";
import { ConfigProvider } from "antd";
import { AntdRegistry } from "@ant-design/nextjs-registry";
import { antdTheme } from "@repo/ui/theme";

// Site-wide providers stay minimal: antd is still needed by the shared navbar.
// React Query/Zodios only load on /auth/* (see app/auth/layout.tsx).
const CatalogVisibility = createContext(false);
export const useCatalogVisibility = () => useContext(CatalogVisibility);

export function Providers({ children, showProducts }: { children: React.ReactNode; showProducts: boolean }) {
  return (
    <AntdRegistry>
      <ConfigProvider theme={antdTheme}><CatalogVisibility.Provider value={showProducts}>{children}</CatalogVisibility.Provider></ConfigProvider>
    </AntdRegistry>
  );
}
