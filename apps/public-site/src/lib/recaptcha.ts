"use client";

import { useCallback, useEffect, useRef } from "react";
import { clientEnv } from "@/config/env";

/**
 * reCAPTCHA v3 rendered explicitly as an INLINE badge (instead of Google's
 * floating bottom-right badge) so it can sit inside the form, e.g. right above
 * the submit button. v3 has no "I'm not a robot" checkbox: the badge is the
 * visible part, scoring stays invisible.
 */
type RecaptchaApi = {
  ready: (callback: () => void) => void;
  render: (
    container: HTMLElement,
    params: { sitekey: string; badge: "inline"; size: "invisible" },
  ) => number;
  execute: (widgetId: number, options: { action: string }) => Promise<string>;
  reset?: (widgetId: number) => void;
};

const ONLOAD_CALLBACK = "__dxRecaptchaOnload";
let apiPromise: Promise<RecaptchaApi> | null = null;

function recaptchaApi(): RecaptchaApi | undefined {
  const api = (window as unknown as { grecaptcha?: Partial<RecaptchaApi> }).grecaptcha;
  return typeof api?.render === "function" ? (api as RecaptchaApi) : undefined;
}

/** Loads api.js once per page (explicit render mode). */
function loadRecaptcha(): Promise<RecaptchaApi> {
  const existing = recaptchaApi();
  if (existing) return new Promise((resolve) => existing.ready(() => resolve(existing)));
  if (apiPromise) return apiPromise;

  apiPromise = new Promise<RecaptchaApi>((resolve, reject) => {
    (window as unknown as Record<string, unknown>)[ONLOAD_CALLBACK] = () => {
      const api = recaptchaApi();
      if (api) resolve(api);
      else reject(new Error("reCAPTCHA loaded without an API"));
    };
    const script = document.createElement("script");
    script.src = `https://www.google.com/recaptcha/api.js?render=explicit&onload=${ONLOAD_CALLBACK}`;
    script.async = true;
    script.defer = true;
    script.onerror = () => {
      apiPromise = null;
      reject(new Error("reCAPTCHA script failed to load"));
    };
    document.head.appendChild(script);
  });
  return apiPromise;
}

/**
 * Renders the inline badge into `containerRef` and returns `getToken()`,
 * which mints a fresh single-use token for `action` (call it right before
 * submitting, after client-side validation).
 */
export function useInlineRecaptcha(action: string) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetRef = useRef<Promise<{ api: RecaptchaApi; widgetId: number }> | null>(null);

  useEffect(() => {
    if (!clientEnv.CAPTCHA_ENABLED || !containerRef.current) return;
    const container = containerRef.current;

    const widget = loadRecaptcha().then((api) => {
      container.innerHTML = "";
      const host = document.createElement("div");
      container.appendChild(host);
      const widgetId = api.render(host, {
        sitekey: clientEnv.CAPTCHA_SITE_KEY,
        badge: "inline",
        size: "invisible",
      });
      return { api, widgetId };
    });
    widget.catch(() => undefined);
    widgetRef.current = widget;

    return () => {
      widgetRef.current = null;
      container.innerHTML = "";
    };
  }, []);

  const getToken = useCallback(async () => {
    if (!clientEnv.CAPTCHA_ENABLED) return "captcha-disabled";
    const widget = widgetRef.current;
    if (!widget) throw new Error("reCAPTCHA is not initialised");

    const { api, widgetId } = await Promise.race([
      widget,
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("reCAPTCHA load timed out")), 10_000),
      ),
    ]);
    return api.execute(widgetId, { action });
  }, [action]);

  return { containerRef, getToken };
}
