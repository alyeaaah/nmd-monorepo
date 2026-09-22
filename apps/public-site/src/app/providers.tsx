"use client";

import React from "react";
import { ConfigProvider } from "antd";
import { AntdRegistry } from "@ant-design/nextjs-registry";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { antdTheme } from "@repo/ui/theme";

// Providers live in apps/*, not packages/ui, per the boundary rules:
// data fetching (React Query) and framework wiring (Antd SSR registry)
// are app concerns, @repo/ui only supplies the theme tokens.
const queryClient = new QueryClient();

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AntdRegistry>
      <ConfigProvider theme={antdTheme}>
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      </ConfigProvider>
    </AntdRegistry>
  );
}
