"use client";

import type { ReactNode } from "react";
import { ExperimentOutlined } from "@ant-design/icons";
import { AlertTriangle } from "react-feather";
import { SiteFooter } from "@/components/landing/SiteFooter";

export type SafetyTone = "brand" | "navy";

export const toneStyles = {
  brand: {
    hero: "bg-brand-800",
    icon: "text-brand-800",
    button: "ds-btn-primary",
  },
  navy: {
    hero: "bg-navy-500",
    icon: "text-navy-500",
    button: "ds-btn-navy",
  },
};

type SafetyFormShellProps = {
  eyebrow: string;
  title: string;
  description: string;
  tone: SafetyTone;
  children: ReactNode;
};

/** Hero, emergency notice and footer shared by the public safety forms. */
export function SafetyFormShell({
  eyebrow,
  title,
  description,
  tone,
  children,
}: SafetyFormShellProps) {
  const styles = toneStyles[tone];

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#f4f8fc] text-[#17304d]">
      <section className={`${styles.hero} text-white`}>
        <div className="mx-auto max-w-[1540px] px-6 py-16 md:px-16 lg:px-24">
          <div className="mb-5 flex items-center gap-4">
            <div className={`flex !h-11 !w-11 items-center justify-center rounded-full ${tone === "brand" ? "bg-brand-200" : "bg-navy-200"} ${styles.icon}`}>
              <ExperimentOutlined className={`!text-${tone}-500 h-6 w-6 flex items-center justify-center`} />
            </div>
            <span className="h-px w-8 bg-white/60" />
            <p className="ds-overline text-white/85">{eyebrow}</p>
          </div>
          <h1 className="font-display text-[34px] font-extrabold leading-tight tracking-normal md:text-[40px]">
            {title}
          </h1>
          <p className="mt-3 max-w-[1100px] text-base font-medium text-white/90">
            {description}
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-[1540px] px-6 py-10 md:px-16 lg:px-24">
        <div className="mx-auto mb-6 flex max-w-[840px] items-start gap-3 rounded-lg bg-[#fde9e7] px-5 py-4 text-body-xs leading-5 text-[#c34a43]">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <p>
            This website is not an emergency service. If you or someone else
            needs urgent medical attention, contact a qualified healthcare
            professional or your nearest hospital immediately.
          </p>
        </div>

        {children}
      </section>
      <SiteFooter />
    </div>
  );
}
