"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { type FormEvent, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { clientEnv } from "@/config/env";
import { axiosInstance } from "@/utils/axios";
import {
  createContactSubmissionRequestSchema,
  type CreateContactSubmissionRequest,
} from "@repo/shared-schema";
import { message as toast } from "antd";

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
  "h-[42px] w-full rounded-xl border border-[#15314e24] bg-white px-3.5 py-3 text-sm font-medium text-[#17304d] shadow-[inset_0_0_0_1px_rgba(21,49,78,0.02),0_2px_5px_rgba(21,49,78,0.05)] outline-none placeholder:text-[#a7afb9]";
const labelClass =
  "mt-[22px] grid gap-2 text-[15px] font-bold text-[#2e3743]";

function optionalText(value: string | null | undefined) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export function ContactForm() {
  const [status, setStatus] = useState<
    "idle" | "submitting" | "success" | "error"
  >("idle");

  const {
    register,
    reset,
    handleSubmit,
    setValue,
    clearErrors,
    formState: { errors },
  } = useForm<CreateContactSubmissionRequest>({
    resolver: zodResolver(createContactSubmissionRequestSchema),
    defaultValues: {
      fullName: "",
      organization: null,
      topic: undefined,
      email: "",
      message: "",
      captchaToken: "",
    },
  });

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

    try {
      const token = await getCaptchaToken();
      setValue("captchaToken", token, { shouldValidate: false });
      clearErrors("captchaToken");
      await handleSubmit(onSubmit)(event);
    } catch {
      setValue("captchaToken", "", { shouldValidate: true });
      setStatus("error");
      toast.error("Captcha verification is not ready. Please try again.");
    }
  }

  async function onSubmit(values: CreateContactSubmissionRequest) {
    setStatus("submitting");

    try {
      await axiosInstance.post("/api/v1/public/contact", {
        fullName: values.fullName,
        organization: optionalText(values.organization),
        topic: values.topic,
        email: values.email,
        message: values.message,
        captchaToken: values.captchaToken,
      });

      reset();
      clearCaptchaToken();
      setStatus("success");
      toast.success("Thank you. Your message has been sent.");
    } catch {
      clearCaptchaToken();
      setStatus("error");
      toast.error("We could not send your message. Please try again.");
    }
  }

  return (
    <form
      className="w-[min(100%,600px)] rounded-[18px] border border-[#15314e1f] bg-white px-[42px] py-10 shadow-[0_18px_42px_rgba(21,49,78,0.05)] max-[720px]:px-[22px] max-[720px]:py-[30px]"
      onSubmit={handleFormSubmit}
      noValidate
    >
      <input type="hidden" {...register("captchaToken")} />

      <div className="grid grid-cols-2 gap-[18px] max-[720px]:grid-cols-1">
        <label className="grid gap-2 text-[15px] font-bold text-[#2e3743]">
          <span>Full name</span>
          <input
            className={inputClass}
            placeholder="Your name"
            type="text"
            {...register("fullName")}
          />
          {errors.fullName ? (
            <span className="text-xs text-[#c34a43]">{errors.fullName.message}</span>
          ) : null}
        </label>
        <label className="grid gap-2 text-[15px] font-bold text-[#2e3743]">
          <span>Organization</span>
          <input
            className={inputClass}
            placeholder="Company or institution"
            type="text"
            {...register("organization")}
          />
        </label>
      </div>

      <label className={labelClass}>
        <span>Topic</span>
        <select className={inputClass} {...register("topic")} defaultValue="">
          <option value="" disabled>
            Select an option
          </option>
          <option value="business">Business enquiry</option>
          <option value="distribution">Distribution</option>
          <option value="partnership">Partnership</option>
          <option value="other">Other</option>
        </select>
        {errors.topic ? (
          <span className="text-xs text-[#c34a43]">{errors.topic.message}</span>
        ) : null}
      </label>

      <label className={labelClass}>
        <span>Email</span>
        <input
          className={inputClass}
          placeholder="you@example.com"
          type="email"
          {...register("email")}
        />
        {errors.email ? (
          <span className="text-xs text-[#c34a43]">{errors.email.message}</span>
        ) : null}
      </label>

      <label className={labelClass}>
        <span>Message</span>
        <textarea
          className="min-h-[122px] w-full resize-y rounded-xl border border-[#15314e24] bg-white px-3.5 py-3 text-sm font-medium text-[#17304d] shadow-[inset_0_0_0_1px_rgba(21,49,78,0.02),0_2px_5px_rgba(21,49,78,0.05)] outline-none placeholder:text-[#a7afb9]"
          placeholder="How can we help?"
          rows={6}
          {...register("message")}
        />
        {errors.message ? (
          <span className="text-xs text-[#c34a43]">{errors.message.message}</span>
        ) : null}
      </label>

      <button
        className="ds-btn ds-btn-md ds-btn-primary mt-6 w-full"
        disabled={status === "submitting"}
        type="submit"
      >
        {status === "submitting" ? "Submitting…" : "Submit"}
      </button>
    </form>
  );
}
