"use client";

import { CloseOutlined } from "@ant-design/icons";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type MouseEvent,
} from "react";
import { Button } from "./Button";

export type AskDexaWidgetProps = {
  iconSrc: string;
  faqUrl?: string;
  /** Public-site origin for suggested links when used outside the public site. */
  baseUrl?: string;
  /**
   * Link to the full Dexan AI page. Pass it only to users who may open Dexan
   * AI (verified HCPs); without it the link is not shown.
   */
  dexanAiLink?: {
    href: string;
    onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
  };
};

const suggestions = [
  { label: "How do I report a side effect?", href: "/safety/side-effect" },
  { label: "How do I report a product quality issue?", href: "/safety/quality-issue" },
  { label: "I have a question about a product", href: "/safety/medical-information" },
  { label: "Which products does Dexa offer in Nigeria?", href: "/products" },
  { label: "How can I contact Dexa?", href: "/contact" },
];

/** "Ask Dexa" launcher with an embedded FAQ or default suggested questions. */
export function AskDexaWidget({
  iconSrc,
  faqUrl,
  baseUrl = "",
  dexanAiLink,
}: AskDexaWidgetProps) {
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
          className="fixed bottom-24 right-8 z-30 w-[380px] max-w-[calc(100vw-36px)] overflow-hidden rounded-2xl bg-white text-gray-darkCharcoal shadow-2xl max-[720px]:right-[18px]"
        >
          {faqUrl ? (
            <iframe
              src={faqUrl}
              title="Ask Dexa FAQ"
              className={`block w-full border-0 bg-white ${dexanAiLink ? "h-[min(512px,calc(100dvh-228px))]" : "h-[min(560px,calc(100dvh-180px))]"}`}
            />
          ) : (<>

            <div className="flex items-center justify-between bg-brand-500 px-5 py-4 text-white">
              <strong className="font-display text-body-md font-semibold">Dexa assistant</strong>
              <Button
                ref={closeRef}
                type="button"
                aria-label="Close Dexa assistant"
                variant="ghost"
                className="h-8 min-w-8 rounded-full p-0 !text-white hover:!bg-white/15"
                onClick={() => {
                  setOpen(false);
                  launcherRef.current?.focus();
                }}
              >
                <CloseOutlined />
              </Button>
            </div>
            <div className="grid max-h-[calc(100dvh-180px)] gap-3 overflow-y-auto p-5">
              <p className="m-0 text-body-sm text-gray-bodyText">
                Hi! I&apos;m the Dexa assistant. How can I help you today?
              </p>
              <ul className="m-0 grid list-none gap-2 p-0">
                {suggestions.map((suggestion) => (
                  <li key={suggestion.href}>
                    <a
                      className="block rounded-xl border border-slate-200 px-4 py-3 text-body-sm font-semibold text-brand-500 no-underline hover:bg-brand-50"
                      href={`${baseUrl}${suggestion.href}`}
                    >
                      {suggestion.label}
                    </a>
                  </li>
                ))}
              </ul>
              <p className="m-0 text-caption text-gray-captionGray">
                For a medical emergency, contact your doctor or local emergency services.
              </p>
            </div>
            {dexanAiLink ? (
              <a
                href={dexanAiLink.href}
                className="block border-t border-slate-200 px-5 py-3 text-center text-body-sm font-semibold text-brand-500 no-underline hover:bg-brand-50"
                onClick={(event) => {
                  dexanAiLink.onClick?.(event);
                  setOpen(false);
                }}
              >
                Go to Dexan AI for a wider and more focused window
              </a>
            ) : null}
          </>
          )}

        </div>
      ) : null}
      <Button
        ref={launcherRef}
        className="!p-2 fixed bottom-6 right-8 z-20 shadow-[0_14px_34px_rgba(67,9,9,0.28)] max-[720px]:bottom-[18px] max-[720px]:right-[18px] !rounded-full"
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        <img
          src={iconSrc}
          alt=""
          className="mr-1 inline-block h-6 w-6 rounded-full bg-white object-contain p-[2px]"
        />
        Ask Dexa
      </Button>
    </>
  );
}
