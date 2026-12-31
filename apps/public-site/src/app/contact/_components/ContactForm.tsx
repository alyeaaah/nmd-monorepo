"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { clientEnv } from "@/config/env";
import { isAxiosError } from "axios";
import { axiosInstance } from "@/utils/axios";
import {
  createContactSubmissionRequestSchema,
  normalizeContactArticleUrl,
  type CreateContactSubmissionRequest,
} from "@repo/shared-schema";

declare global {
  interface Window {
    grecaptcha?: {
      ready: (callback: () => void) => void;
      execute: (siteKey: string, options: { action: string }) => Promise<string>;
    };
  }
}

const RECAPTCHA_ACTION = "contact_submit";

const inputClass =
  "h-[42px] w-full rounded-xl border border-[#15314e24] bg-white px-3.5 py-3 text-sm font-medium text-[#17304d] shadow-[inset_0_0_0_1px_rgba(21,49,78,0.02),0_2px_5px_rgba(21,49,78,0.05)] outline-none focus-visible:ring-2 focus-visible:ring-brand-500 placeholder:text-[#a7afb9]";
const labelClass =
  "mt-[22px] grid gap-2 text-[15px] font-bold text-[#2e3743]";

function optionalText(value: string | null | undefined) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

const fieldNames = ["fullName", "organization", "topic", "email", "message", "articleUrl"] as const;
type FieldName = typeof fieldNames[number];

export function ContactForm({ initialTopic, initialArticleUrl }: {
  initialTopic?: "correction";
  initialArticleUrl?: string | null;
}) {
  const locked = useRef(false);
  const [feedback, setFeedback] = useState("");
  const [status, setStatus] = useState<
    "idle" | "submitting" | "success" | "error"
  >("idle");

  const {
    register,
    reset,
    handleSubmit,
    setValue,
    clearErrors,
    setError,
    trigger,
    formState: { errors },
  } = useForm<CreateContactSubmissionRequest>({
    resolver: zodResolver(createContactSubmissionRequestSchema),
    defaultValues: {
      fullName: "",
      organization: null,
      topic: initialTopic,
      articleUrl: initialArticleUrl ?? "",
      email: "",
      message: "",
      captchaToken: "",
    },
  });

  function fieldError(name: FieldName) {
    return errors[name] ? <span id={`contact-${name}-error`} className="text-xs text-[#a52823]" role="alert">{errors[name]?.message}</span> : null;
  }
  function field(name: FieldName) {
    return {
      ...register(name, { onChange: () => clearErrors(name) }),
      "aria-invalid": !!errors[name],
      "aria-required": ["fullName", "topic", "email", "message"].includes(name) || undefined,
      "aria-describedby": errors[name] ? `contact-${name}-error` : undefined,
    };
  }

  useEffect(() => {
    if (!clientEnv.CAPTCHA_ENABLED) return;

    if (!document.querySelector("script[data-recaptcha-script='true']")) {
      const script = document.createElement("script");
      script.src = `https://www.google.com/recaptcha/api.js?render=${clientEnv.CAPTCHA_SITE_KEY}`;
      script.async = true;
      script.defer = true;
      script.dataset.recaptchaScript = "true";
      document.head.appendChild(script);
    }
  }, []);

  function clearCaptchaToken() {
    setValue("captchaToken", "", { shouldValidate: false });
  }

  function getCaptchaToken() {
    if (!clientEnv.CAPTCHA_ENABLED) {
      return Promise.resolve("captcha-disabled");
    }

    return new Promise<string>((resolve, reject) => {
      const recaptcha = window.grecaptcha;
      if (!recaptcha) {
        reject(new Error("Captcha script is not ready."));
        return;
      }

      recaptcha.ready(() => {
        recaptcha
          .execute(clientEnv.CAPTCHA_SITE_KEY, { action: RECAPTCHA_ACTION })
          .then(resolve)
          .catch(reject);
      });
    });
  }

  async function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current) return;
    locked.current = true;
    setStatus("submitting");
    setFeedback("");
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      if (!await trigger([...fieldNames], { shouldFocus: true })) {
        setStatus("idle");
        return;
      }
      const token = await Promise.race([
        getCaptchaToken(),
        new Promise<never>((_, reject) => {
          timeout = setTimeout(() => reject(new Error("Captcha timed out")), 10000);
        }),
      ]);
      setValue("captchaToken", token, { shouldValidate: false });
      clearErrors("captchaToken");
      await handleSubmit(onSubmit, () => setStatus("idle"))(event);
    } catch {
      setStatus("error");
      setFeedback("Captcha verification is not ready. Please try again.");
    } finally {
      clearTimeout(timeout);
      clearCaptchaToken();
      locked.current = false;
    }
  }

  async function onSubmit(values: CreateContactSubmissionRequest) {
    const rawUrl = optionalText(values.articleUrl);
    const articleUrl = rawUrl ? normalizeContactArticleUrl(rawUrl, clientEnv.PUBLIC_URL) : null;
    if (rawUrl && !articleUrl) {
      setError("articleUrl", { message: "Enter a public NMDC Feed article URL." }, { shouldFocus: true });
      setStatus("idle");
      return;
    }

    try {
      await axiosInstance.post("/api/v1/public/contact", {
        ...values,
        organization: optionalText(values.organization),
        articleUrl,
      });

      reset({ fullName: "", organization: null, topic: undefined, articleUrl: "", email: "", message: "", captchaToken: "" });
      setStatus("success");
      setFeedback("Thank you. Your message has been received.");
    } catch (error) {
      setStatus("error");
      let mapped = false;
      if (isAxiosError(error)) {
        const issues: unknown = error.response?.data?.issues;
        if (Array.isArray(issues)) for (const issue of issues) {
          const name = issue?.path?.[0];
          if (fieldNames.includes(name) && typeof issue.message === "string") {
            setError(name, { message: issue.message }, { shouldFocus: !mapped });
            mapped = true;
          }
        }
        if (mapped) {
          setFeedback("Please correct the highlighted fields.");
          return;
        }
        if (error.response?.status === 429) {
          setFeedback("Too many requests. Please wait and try again.");
          return;
        }
        if (error.response?.status === 400 && typeof error.response.data?.error === "string" && error.response.data.error.startsWith("Captcha")) {
          setFeedback("Captcha verification failed. Please try again.");
          return;
        }
      }
      setFeedback("We could not send your message. Please try again.");
    }
  }

  return (
    <form
      className="w-[min(100%,600px)] rounded-[18px] border border-[#15314e1f] bg-white px-[42px] py-10 shadow-[0_18px_42px_rgba(21,49,78,0.05)] max-md:px-[22px] max-md:py-[30px]"
      onSubmit={handleFormSubmit}
      aria-label="Contact NMDC Feed"
      aria-busy={status === "submitting"}
      noValidate
    >
      <input type="hidden" {...register("captchaToken")} />

      <div className="grid grid-cols-2 gap-[18px] max-md:grid-cols-1">
        <label className="grid gap-2 text-[15px] font-bold text-[#2e3743]">
          <span>Full name</span>
          <input
            className={inputClass}
            placeholder="Your name"
            type="text"
            {...field("fullName")}
          />
          {fieldError("fullName")}
        </label>
        <label className="grid gap-2 text-[15px] font-bold text-[#2e3743]">
          <span>Organization</span>
          <input
            className={inputClass}
            placeholder="Company or institution"
            type="text"
            {...field("organization")}
          />
          {fieldError("organization")}
        </label>
      </div>

      <label className={labelClass}>
        <span>Topic</span>
        <select className={inputClass} {...field("topic")} defaultValue={initialTopic ?? ""}>
          <option value="" disabled>
            Select an option
          </option>
          <option value="news_tip">News tip</option>
          <option value="correction">Correction</option>
          <option value="partnership">Partnership</option>
          <option value="feedback">Feedback</option>
        </select>
        {fieldError("topic")}
      </label>

      <label className={labelClass}>
        <span>Article URL (optional)</span>
        <input className={inputClass} type="url" placeholder="Link to the article" {...field("articleUrl")} />
        {fieldError("articleUrl")}
      </label>
      <label className={labelClass}>
        <span>Email</span>
        <input
          className={inputClass}
          placeholder="you@example.com"
          type="email"
          {...field("email")}
        />
        {fieldError("email")}
      </label>

      <label className={labelClass}>
        <span>Message</span>
        <textarea
          className="min-h-[122px] w-full resize-y rounded-xl border border-[#15314e24] bg-white px-3.5 py-3 text-sm font-medium text-[#17304d] shadow-[inset_0_0_0_1px_rgba(21,49,78,0.02),0_2px_5px_rgba(21,49,78,0.05)] outline-none focus-visible:ring-2 focus-visible:ring-brand-500 placeholder:text-[#a7afb9]"
          placeholder="How can we help?"
          rows={6}
          {...field("message")}
        />
        {fieldError("message")}
      </label>

      <button
        className="ds-btn ds-btn-md ds-btn-primary mt-6 w-full"
        disabled={status === "submitting"}
        type="submit"
      >
        {status === "submitting" ? "Submitting…" : "Submit"}
      </button>
      <p role="status" aria-live="polite" className="mt-3 text-sm text-navy-500">{feedback}</p>
    </form>
  );
}
