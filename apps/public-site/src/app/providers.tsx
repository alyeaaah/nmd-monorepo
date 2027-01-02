"use client";

import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { ConfigProvider } from "antd";
import { AntdRegistry } from "@ant-design/nextjs-registry";
import { antdTheme } from "@repo/ui/theme";

export type ReaderThemePreference = "system" | "light" | "dark";
type ReaderThemeContextValue = {
  preference: ReaderThemePreference;
  resolvedTheme: "light" | "dark" | null;
  setPreference: (preference: ReaderThemePreference) => void;
};
const ReaderThemeContext = createContext<ReaderThemeContextValue | null>(null);
export function useReaderTheme() {
  const value = useContext(ReaderThemeContext);
  if (!value) throw new Error("useReaderTheme must be used within Providers");
  return value;
}
function applyReaderTheme(preference: ReaderThemePreference, systemDark: boolean) {
  const dark = preference === "dark" || (preference === "system" && systemDark);
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  return dark ? "dark" : "light";
}

// Site-wide providers stay minimal: antd is still needed by the shared navbar.
// React Query/Zodios only load on /auth/* (see app/auth/layout.tsx).
const RubricsContext = createContext<import("@/lib/readerRubrics").ReaderRubric[]>([]);
export const useReaderRubrics = () => useContext(RubricsContext);
const CatalogVisibility = createContext(false);
export const useCatalogVisibility = () => useContext(CatalogVisibility);

export function Providers({ children, showProducts, rubrics = [] }: { children: React.ReactNode; showProducts: boolean; rubrics?: import("@/lib/readerRubrics").ReaderRubric[] }) {
  const [preference, setPreferenceState] = useState<ReaderThemePreference>("system");
  const [resolvedTheme, setResolvedTheme] = useState<"light" | "dark" | null>(null);
  const preferenceRef = useRef<ReaderThemePreference>("system");
  useEffect(() => {
    let saved: ReaderThemePreference = "system";
    try {
      const stored = window.localStorage.getItem("nmdc-reader-theme");
      if (stored === "light" || stored === "dark") saved = stored;
    } catch {
      // Storage may be disabled; the system preference still works.
    }
    preferenceRef.current = saved;
    setPreferenceState(saved);
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    setResolvedTheme(applyReaderTheme(saved, media.matches));
    const updateSystemTheme = () => {
      if (preferenceRef.current === "system") setResolvedTheme(applyReaderTheme("system", media.matches));
    };
    media.addEventListener("change", updateSystemTheme);
    return () => media.removeEventListener("change", updateSystemTheme);
  }, []);
  const setPreference = (next: ReaderThemePreference) => {
    try {
      if (next === "system") window.localStorage.removeItem("nmdc-reader-theme");
      else window.localStorage.setItem("nmdc-reader-theme", next);
    } catch {
      // Keep the in-memory choice for this page when storage is unavailable.
    }
    preferenceRef.current = next;
    setPreferenceState(next);
    setResolvedTheme(applyReaderTheme(next, window.matchMedia("(prefers-color-scheme: dark)").matches));
  };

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
      <ConfigProvider theme={antdTheme}><ReaderThemeContext.Provider value={{ preference, resolvedTheme, setPreference }}>
        <CatalogVisibility.Provider value={showProducts}><RubricsContext.Provider value={rubrics}>{children}</RubricsContext.Provider></CatalogVisibility.Provider>
      </ReaderThemeContext.Provider></ConfigProvider>
    </AntdRegistry>
  );
}
