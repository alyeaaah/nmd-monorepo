import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { ConfigProvider } from "antd";
import { QueryClientProvider } from "@tanstack/react-query";
import { antdTheme } from "@repo/ui/theme";
import { queryClient } from "./lib/queryClient";
import { GlobalLoadingProvider } from "./components/GlobalLoadingOverlay";
import "@repo/ui/styles.css";
import "./index.css";
import App from "./App";
import { ConfirmProvider } from "./components/confirm";
import { clearLegacySessionCookies } from "@repo/ui/auth";
import { redirectToCanonicalHost } from "./lib/canonicalHost";

// Remove JS-readable tokens written by builds before the HttpOnly cookie switch.
clearLegacySessionCookies();

const redirecting = redirectToCanonicalHost();

// CSR entry: unlike public-site, there is no SSR step — the whole app
// mounts client-side. Auth/session + routing/state wiring lives here,
// same pattern as public-site's app/providers.tsx, kept app-local per
// the boundary rules.
if (!redirecting) ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ConfigProvider theme={antdTheme}>
      <QueryClientProvider client={queryClient}>
        <GlobalLoadingProvider>
          <ConfirmProvider>
            <BrowserRouter basename="/dashboard">
              <App />
            </BrowserRouter>
          </ConfirmProvider>
        </GlobalLoadingProvider>
      </QueryClientProvider>
    </ConfigProvider>
  </React.StrictMode>
);
