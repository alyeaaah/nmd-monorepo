import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { ConfigProvider } from "antd";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { antdTheme } from "@repo/ui/theme";
import "@repo/ui/styles.css";
import "./index.css";
import App from "./App";

// CSR entry: unlike public-site, there is no SSR step — the whole app
// mounts client-side. Auth/session + routing/state wiring lives here,
// same pattern as public-site's app/providers.tsx, kept app-local per
// the boundary rules.
const queryClient = new QueryClient();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ConfigProvider theme={antdTheme}>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter basename="/dashboard">
          <App />
        </BrowserRouter>
      </QueryClientProvider>
    </ConfigProvider>
  </React.StrictMode>
);
