"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

const START_NAVIGATION_PROGRESS_EVENT = "public-site:navigation-progress-start";

export function startNavigationProgress() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(START_NAVIGATION_PROGRESS_EVENT));
}

export function NavigationProgress() {
  return (
    <Suspense fallback={null}>
      <NavigationProgressBar />
    </Suspense>
  );
}

function NavigationProgressBar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname}?${searchParams.toString()}`;
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);
  const startedRef = useRef(false);
  const intervalRef = useRef<number>();
  const completionRef = useRef<number>();
  const safetyRef = useRef<number>();

  const clearTimers = useCallback(() => {
    if (intervalRef.current) window.clearInterval(intervalRef.current);
    if (completionRef.current) window.clearTimeout(completionRef.current);
    if (safetyRef.current) window.clearTimeout(safetyRef.current);
    intervalRef.current = undefined;
    completionRef.current = undefined;
    safetyRef.current = undefined;
  }, []);

  const complete = useCallback(() => {
    if (!startedRef.current) return;

    clearTimers();
    startedRef.current = false;
    setProgress(100);
    completionRef.current = window.setTimeout(() => {
      setVisible(false);
      setProgress(0);
    }, 220);
  }, [clearTimers]);

  const start = useCallback(() => {
    clearTimers();
    startedRef.current = true;
    setVisible(true);
    setProgress((current) => Math.max(current, 12));

    intervalRef.current = window.setInterval(() => {
      setProgress((current) => {
        if (current >= 90) return current;
        return current + Math.max(1, (90 - current) * 0.12);
      });
    }, 180);

    safetyRef.current = window.setTimeout(complete, 15_000);
  }, [clearTimers, complete]);

  useEffect(() => {
    complete();
  }, [complete, routeKey]);

  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const anchor = (event.target as Element | null)?.closest("a");
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;

      const destination = new URL(anchor.href, window.location.href);
      if (
        destination.origin !== window.location.origin ||
        !["http:", "https:"].includes(destination.protocol)
      ) {
        return;
      }

      const currentRoute = `${window.location.pathname}${window.location.search}`;
      const destinationRoute = `${destination.pathname}${destination.search}`;
      if (currentRoute === destinationRoute) return;

      start();
    };

    window.addEventListener(START_NAVIGATION_PROGRESS_EVENT, start);
    window.addEventListener("popstate", start);
    document.addEventListener("click", handleClick, true);

    return () => {
      clearTimers();
      window.removeEventListener(START_NAVIGATION_PROGRESS_EVENT, start);
      window.removeEventListener("popstate", start);
      document.removeEventListener("click", handleClick, true);
    };
  }, [clearTimers, start]);

  if (!visible) return null;

  return (
    <div
      aria-label="Loading page"
      aria-valuemax={100}
      aria-valuemin={0}
      aria-valuenow={Math.round(progress)}
      className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px] overflow-hidden bg-[#b92b26]/15"
      role="progressbar"
    >
      <div
        className="h-full origin-left bg-[#b92b26] shadow-[0_0_8px_rgba(185,43,38,0.55)] transition-transform duration-200 ease-out"
        style={{ transform: `scaleX(${progress / 100})` }}
      />
    </div>
  );
}
