"use client";

import React from "react";
import { ConfigProvider } from "antd";
import { AntdRegistry } from "@ant-design/nextjs-registry";
import { antdTheme } from "@repo/ui/theme";

// Site-wide providers stay minimal: antd is still needed by the shared navbar.
// React Query/Zodios only load on /auth/* (see app/auth/layout.tsx).
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AntdRegistry>
      <ConfigProvider theme={antdTheme}>{children}</ConfigProvider>
    </AntdRegistry>
  );
}
