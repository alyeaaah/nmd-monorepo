"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { observeReaderMotion, readerRouteEntrance } from "@/lib/readerMotion";

export function ScrollReveal() {
  const pathname = usePathname();
  const previousPath = useRef(pathname);

  useEffect(() => {
    const main = document.getElementById("main-content");
    if (!main) return;
    const changedRoute = previousPath.current !== pathname;
    previousPath.current = pathname;
    const cleanupEntrance = changedRoute ? readerRouteEntrance(main) : () => {};
    const cleanupReveal = observeReaderMotion(main);
    return () => { cleanupReveal(); cleanupEntrance(); };
  }, [pathname]);

  return null;
}
