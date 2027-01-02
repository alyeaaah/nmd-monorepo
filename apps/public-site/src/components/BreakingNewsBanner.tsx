"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { dataResponseSchema } from "@repo/shared-schema";
import { publicBreakingPlacementSchema, type PublicBreakingPlacement } from "@repo/shared-schema/v1";
import { clientEnv } from "@/config/env";
import { activeBreakingPlacement, breakingDeadline, breakingStoryHref } from "@/lib/breakingBanner";
import LayoutWrapper from "@/components/LayoutWrapper";

const responseSchema = dataResponseSchema(publicBreakingPlacementSchema.nullable());
const REFRESH_MS = 15000;

export function BreakingNewsBanner() {
  const [visible, setVisible] = useState<PublicBreakingPlacement | null>(null);
  const link = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    let stopped = false, sequence = 0;
    let pending: AbortController | null = null;
    let expire: ReturnType<typeof setTimeout> | undefined;
    let timeout: ReturnType<typeof setTimeout> | undefined;

    function hide() {
      if (stopped) return;
      if (link.current && document.activeElement === link.current)
        document.getElementById("main-content")?.focus();
      setVisible(null);
    }
    function cancelExpiry() { if (expire !== undefined) clearTimeout(expire); expire = undefined; }
    function endAt(deadline: number, expiryWall: number) {
      cancelExpiry();
      function check() {
        if (stopped) return;
        const remaining = Math.min(deadline - performance.now(), expiryWall - Date.now());
        if (remaining <= 0) { hide(); return; }
        expire = setTimeout(check, Math.min(remaining, REFRESH_MS));
      }
      check();
    }
    async function refresh() {
      if (stopped || document.visibilityState === "hidden") return;
      const id = ++sequence;
      pending?.abort();
      if (timeout !== undefined) clearTimeout(timeout);
      const controller = new AbortController();
      pending = controller;
      const began = performance.now();
      timeout = setTimeout(() => controller.abort(), 5000);
      try {
        // Staging and local reverse proxy use the configured same-origin API;
        // production may use its configured separate API origin.
        const url = new URL("/api/v1/public/news/breaking", clientEnv.API_URL);
        const response = await fetch(url, { cache: "no-store", credentials: "same-origin",
          signal: controller.signal, headers: { Accept: "application/json" }, redirect: "error" });
        if (!response.ok) throw new Error("Unavailable");
        const parsed = responseSchema.safeParse(await response.json());
        if (stopped || id !== sequence) return;
        const now = Date.now(), mono = performance.now();
        const serverDate = Date.parse(response.headers.get("date") ?? "");
        const rtt = mono - began;
        const conservativeNow = Math.max(now, Number.isFinite(serverDate) ? serverDate + 1000 + rtt : now);
        const entry = parsed.success ? activeBreakingPlacement(parsed.data.data, conservativeNow) : null;
        if (!entry) { cancelExpiry(); hide(); return; }
        const deadline = breakingDeadline(entry, now, mono, response.headers.get("date"), rtt);
        if (deadline <= mono) { cancelExpiry(); hide(); return; }
        setVisible(entry);
        endAt(deadline, Date.parse(entry.expiresAt));
      } catch {
        if (!stopped && id === sequence) { cancelExpiry(); hide(); }
      } finally {
        if (id === sequence && timeout !== undefined) { clearTimeout(timeout); timeout = undefined; pending = null; }
      }
    }
    function resume() {
      // Fail closed during tab suspension / BFCache restore until a fresh public
      // response proves the alert remains live. Don't keep stale title on focus.
      if (document.visibilityState === "hidden") {
        ++sequence;
        pending?.abort();
        if (timeout !== undefined) clearTimeout(timeout);
        timeout = undefined;
        cancelExpiry();
        hide();
      } else {
        cancelExpiry();
        hide();
        void refresh();
      }
    }
    const interval = setInterval(() => { void refresh(); }, REFRESH_MS);
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("focus", resume);
    window.addEventListener("pageshow", resume);
    void refresh();
    return () => {
      stopped = true;
      pending?.abort();
      cancelExpiry();
      if (timeout !== undefined) clearTimeout(timeout);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("focus", resume);
      window.removeEventListener("pageshow", resume);
    };
  }, []);

  return <div aria-live="polite" aria-atomic="true">
    {visible ? <aside aria-label="Breaking news" className="bg-neutral-900 text-white">
      <LayoutWrapper className="min-w-0 py-3">
        <Link ref={link} href={breakingStoryHref(visible)} className="flex min-w-0 flex-col gap-1 rounded font-semibold text-white underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white sm:flex-row sm:items-baseline sm:gap-3">
          <span className="break-words text-caption font-semibold uppercase tracking-wider text-brand-300">{visible.label}</span>
          <span className="min-w-0 break-words text-body-md">{visible.title}</span>
        </Link>
      </LayoutWrapper>
    </aside> : null}
  </div>;
}
