"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

const sectionSelector = "main section";
const itemSelector = "article, li";
const motionClasses = {
  up: "motion-safe:animate-fade-slide-up",
  left: "motion-safe:animate-fade-slide-left",
  right: "motion-safe:animate-fade-slide-right",
} as const;

function motionSpeed(element: Element) {
  const speed = element.getAttribute("data-motion-speed");
  return speed && /^(?:\d+(?:\.\d+)?)(?:ms|s)$/.test(speed) ? speed : undefined;
}

function applyMotion(
  element: HTMLElement,
  direction: keyof typeof motionClasses,
  speed?: string
) {
  element.classList.add(motionClasses[direction]);
  if (speed) element.style.animationDuration = speed;
}

function revealSection(section: Element) {
  const sectionDirection = section.getAttribute("data-motion");
  const direction =
    sectionDirection === "left" || sectionDirection === "right" || sectionDirection === "up"
      ? sectionDirection
      : "up";
  const sectionSpeed = motionSpeed(section);
  applyMotion(section as HTMLElement, direction, sectionSpeed);

  section.querySelectorAll<HTMLElement>("[data-motion]").forEach((element, index) => {
    const direction = element.dataset.motion;
    if (direction === "left" || direction === "right" || direction === "up") {
      applyMotion(element, direction, motionSpeed(element) ?? sectionSpeed);
      element.style.animationDelay = `${index * 230}ms`;
    }
  });

  section.querySelectorAll(itemSelector).forEach((item, index) => {
    const closestSection = item.closest(sectionSelector);
    if (closestSection !== section) return;

    applyMotion(item as HTMLElement, "up", motionSpeed(item) ?? sectionSpeed);
    (item as HTMLElement).style.animationDelay = `${index * 230}ms`;
  });
}

export function ScrollReveal() {
  const pathname = usePathname();

  useEffect(() => {
    const sections = Array.from(document.querySelectorAll(sectionSelector));

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      sections.forEach(revealSection);
      return;
    }

    if (!("IntersectionObserver" in window)) {
      sections.forEach(revealSection);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          revealSection(entry.target);
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -8% 0px" }
    );

    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [pathname]);

  return null;
}
