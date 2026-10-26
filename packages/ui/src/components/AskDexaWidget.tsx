"use client";

import { CloseOutlined } from "@ant-design/icons";
import { useEffect, useId, useRef, useState } from "react";

export type AskDexaWidgetProps = {
  iconSrc: string;
  /** Prefix for links (public-site origin); "" keeps them relative. */
  baseUrl?: string;
};

const suggestions: { label: string; href: string }[] = [
  { label: "How do I report a side effect?", href: "/safety/side-effect" },
  { label: "How do I report a product quality issue?", href: "/safety/quality-issue" },
  { label: "I have a question about a product", href: "/safety/medical-information" },
  { label: "Which products does Dexa offer in Nigeria?", href: "/products" },
  { label: "How can I contact Dexa?", href: "/contact" },
];

/**
 * "Ask Dexa" launcher + panel. Until the conversational assistant ships, the
 * panel routes visitors to the right channel through suggested questions.
 */
export function AskDexaWidget({ iconSrc, baseUrl = "" }: AskDexaWidgetProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        launcherRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      {open ? (
        <div
          id={panelId}
          role="dialog"
          aria-label="Dexa assistant"
          className="fixed bottom-24 right-8 z-30 w-[340px] max-w-[calc(100vw-36px)] overflow-hidden rounded-2xl bg-white text-[#0d1b2f] shadow-[0_24px_60px_rgba(13,27,47,0.25)] max-[720px]:right-[18px]"
        >
          <div className="flex items-center justify-between bg-[#b92b26] px-5 py-4 text-white">
            <strong className="font-[raleway] text-[16px]">Dexa assistant</strong>
            <button
              ref={closeRef}
              type="button"
              aria-label="Close Dexa assistant"
              className="grid h-8 w-8 place-items-center rounded-full text-white hover:bg-white/15"
              onClick={() => {
                setOpen(false);
                launcherRef.current?.focus();
              }}
            >
              <CloseOutlined />
            </button>
          </div>
          <div className="grid gap-3 p-5">
            <p className="m-0 text-[14px] text-[#425466]">
              Hi! I&apos;m the Dexa assistant. How can I help you today?
            </p>
            <ul className="m-0 grid list-none gap-2 p-0">
              {suggestions.map((suggestion) => (
                <li key={suggestion.href}>
                  <a
                    className="block rounded-xl border border-[#e2e8f0] px-4 py-3 text-[13px] font-semibold text-[#b92b26] no-underline hover:bg-[#fff0f0]"
                    href={`${baseUrl}${suggestion.href}`}
                  >
                    {suggestion.label}
                  </a>
                </li>
              ))}
            </ul>
            <p className="m-0 text-[11px] text-[#8ba0b6]">
              For a medical emergency, contact your doctor or local emergency services.
            </p>
          </div>
        </div>
      ) : null}
      <button
        ref={launcherRef}
        className="ds-btn ds-btn-md px-4 ds-btn-primary fixed bottom-6 right-8 z-20 shadow-[0_14px_34px_rgba(67,9,9,0.28)] max-[720px]:bottom-[18px] max-[720px]:right-[18px]"
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        <img
          src={iconSrc}
          alt=""
          className="mr-2 inline-block h-6 w-6 rounded-full bg-white object-contain p-[2px]"
        />
        Ask Dexa
      </button>
    </>
  );
}
