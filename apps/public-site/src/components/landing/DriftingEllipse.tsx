"use client";

import { useEffect, useRef } from "react";

export function DriftingEllipse() {
  const containerRef = useRef<HTMLDivElement>(null);
  const ellipseRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    const ellipse = ellipseRef.current;
    if (!container || !ellipse) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let animation: Animation | undefined;

    function restart() {
      animation?.cancel();
      if (!container || !ellipse || reducedMotion.matches) return;

      const maxX = Math.max(0, container.clientWidth - ellipse.offsetWidth);
      const maxY = Math.max(0, container.clientHeight - ellipse.offsetHeight);
      let position = { x: 0, y: maxY * 0.8 };

      function drift() {
        if (!ellipse) return;
        const next = { x: Math.random() * maxX, y: Math.random() * maxY };
        const previousAnimation = animation;
        animation = ellipse.animate(
          [
            { transform: `translate3d(${position.x}px, ${position.y}px, 0)` },
            { transform: `translate3d(${next.x}px, ${next.y}px, 0)` },
          ],
          {
            duration: 8000 + (Math.floor(Math.random() * 9) + 1) * 1000,
            easing: "ease-in-out",
            fill: "forwards",
          },
        );
        previousAnimation?.cancel();
        position = next;
        animation.onfinish = drift;
      }

      drift();
    }

    const observer = new ResizeObserver(restart);
    observer.observe(container);
    reducedMotion.addEventListener("change", restart);

    return () => {
      observer.disconnect();
      reducedMotion.removeEventListener("change", restart);
      animation?.cancel();
    };
  }, []);

  return (
    <div ref={containerRef} aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <div
        ref={ellipseRef}
        className="absolute left-0 top-0 h-72 max-h-[80%] w-96 max-w-[70%] rounded-full bg-teal-200/40 blur-3xl motion-safe:will-change-transform"
      />
    </div>
  );
}
