"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { clientEnv } from "@/config/env";
import { axiosInstance } from "@/utils/axios";
import { useInlineRecaptcha } from "@/lib/recaptcha";
import {
  createSafetyMedicalRequestSchema,
  createSafetyReportRequestSchema,
  type CreateSafetyMedicalRequest,
  type CreateSafetyReportRequest,
  type SafetyReportType,
} from "@repo/shared-schema";
import { message as toast } from "antd";
import { ChevronDown } from "react-feather";
import {
  SafetyFormShell,
  toneStyles,
  type SafetyTone,
} from "./SafetyFormShell";
import { z } from "zod";
import { isAxiosError } from "axios";

type SafetyField = {
  name: string;
  label: string;
  placeholder: string;
  wide?: boolean;
  textarea?: boolean;
};

type SafetyPublicFormPageProps = {
  eyebrow: string;
  title: string;
  description: string;
  tone: SafetyTone;
  fields: SafetyField[];
  submission:
    | {
        kind: "report";
        type: SafetyReportType;
      }
    | {
        kind: "medical";
      };
};

/**
 * The captcha token is NOT a form field: it is fetched right before the POST,
 * only after client-side validation passed. reCAPTCHA v3 tokens are single-use
 * and expire after 2 minutes, so a token generated earlier (or kept in form
 * state across a failed attempt) is rejected by the server.
 */
type SafetyFormValues =
  | Omit<CreateSafetyReportRequest, "captchaToken">
  | Omit<CreateSafetyMedicalRequest, "captchaToken">;

const RECAPTCHA_ACTION = "safety_submit";

// Same limits as the API schemas in @repo/shared-schema.
const FIELD_MAX_LENGTH: Record<string, number> = {
  fullName: 160,
  email: 255,
  phone: 64,
  productName: 255,
  batchNumber: 120,
  description: 5000,
  question: 5000,
};

function optionalText(value: string | null | undefined) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function fieldError(errors: Record<string, unknown>, name: string) {
  const error = errors[name] as { message?: unknown } | undefined;
  return typeof error?.message === "string" ? error.message : null;
}

export function SafetyPublicFormPage({
  eyebrow,
  title,
  description,
  tone,
  fields,
  submission,
}: SafetyPublicFormPageProps) {
  const styles = toneStyles[tone];
  const [status, setStatus] = useState<
    "idle" | "submitting" | "success" | "error"
  >("idle");
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const schema = useMemo(() => {
    const consent = z.literal(true, {
      errorMap: () => ({ message: "Consent is required." }),
    });

    return submission.kind === "report"
      ? createSafetyReportRequestSchema
          .omit({ captchaToken: true })
          .extend({ consent })
      : createSafetyMedicalRequestSchema
          .omit({ captchaToken: true })
          .extend({ consent });
  }, [submission.kind]);
  const {
    register,
    reset,
    handleSubmit,
    formState: { errors },
  } = useForm<SafetyFormValues>({
    resolver: zodResolver(schema),
    defaultValues:
      submission.kind === "report"
        ? {
            type: submission.type,
            reporterType: undefined,
            fullName: "",
            email: "",
            phone: "",
            productName: "",
            batchNumber: "",
            description: "",
            consent: false as unknown as true,
          }
        : {
            reporterType: undefined,
            fullName: "",
            email: "",
            phone: "",
            productName: "",
            question: "",
            consent: false as unknown as true,
          },
  });

  const recaptcha = useInlineRecaptcha(RECAPTCHA_ACTION);

  function serverMessage(error: unknown) {
    if (isAxiosError(error)) {
      const data = error.response?.data as { error?: unknown } | undefined;
      if (error.response?.status === 429) {
        return "Too many submissions. Please wait a while and try again.";
      }
      if (
        typeof data?.error === "string" &&
        data.error !== "Validation failed"
      ) {
        return data.error;
      }
    }
    return "We could not submit the form. Please check the required fields and try again.";
  }

  async function onSubmit(values: SafetyFormValues) {
    setStatus("submitting");
    setFeedbackMessage(null);

    let captchaToken: string;
    try {
      captchaToken = await recaptcha.getToken();
    } catch {
      setStatus("error");
      setFeedbackMessage(
        "Captcha verification could not load. Please check your connection, disable blockers for this site, and try again.",
      );
      return;
    }

    try {
      if (submission.kind === "report") {
        const payload = values as Omit<
          CreateSafetyReportRequest,
          "captchaToken"
        >;
        await axiosInstance.post("/api/v1/public/safety/reports", {
          type: submission.type,
          reporterType: payload.reporterType,
          fullName: payload.fullName,
          email: payload.email,
          phone: optionalText(payload.phone),
          productName: payload.productName,
          batchNumber: optionalText(payload.batchNumber),
          description: payload.description,
          consent: payload.consent,
          captchaToken,
        });
      } else {
        const payload = values as Omit<
          CreateSafetyMedicalRequest,
          "captchaToken"
        >;
        await axiosInstance.post("/api/v1/public/safety/medical-information", {
          reporterType: payload.reporterType,
          fullName: payload.fullName,
          email: payload.email,
          phone: optionalText(payload.phone),
          productName: optionalText(payload.productName),
          question: payload.question,
          consent: payload.consent,
          captchaToken,
        });
      }

      reset();
      setStatus("success");
      setFeedbackMessage("Thank you. Your submission has been received.");
      toast.success("Your report has been submitted.");
    } catch (error) {
      setStatus("error");
      setFeedbackMessage(serverMessage(error));
    }
  }

  return (
    <SafetyFormShell
      eyebrow={eyebrow}
      title={title}
      description={description}
      tone={tone}
    >
      <form
        className="mx-auto max-w-[840px] rounded-lg border border-[#dbe3ec] bg-white p-7 shadow-[0_10px_24px_rgba(13,27,47,0.06)]"
        onSubmit={handleSubmit(onSubmit)}
        noValidate
      >
        {submission.kind === "report" ? (
          <input type="hidden" {...register("type")} />
        ) : null}
        <label className="mb-5 block" data-motion="left">
          <span className="mb-2 block text-sm text-gray-darkCharcoal">
            Who is reporting?
          </span>
          <div className="relative">
            <select
              className="h-11 w-full appearance-none rounded-lg border border-[#dbe3ec] bg-white pl-3 pr-10 text-body-sm text-gray-darkCharcoal outline-none focus:border-[#b92b26] focus:ring-2 focus:ring-[#b92b2626]"
              {...register("reporterType", {
                setValueAs: (value: string) => value || undefined,
              })}
            >
              <option value="">Select an option</option>
              <option>Patient</option>
              <option>Caregiver</option>
              <option>Healthcare professional</option>
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-darkCharcoal"
            />
          </div>
          {fieldError(errors, "reporterType") ? (
            <span className="mt-1 block text-xs text-[#c34a43]">
              {fieldError(errors, "reporterType")}
            </span>
          ) : null}
        </label>

        <div className="grid gap-5 md:grid-cols-2">
          {fields.map((field) => (
            <label
              className={field.wide ? "block md:col-span-2" : "block"}
              data-motion="left"
              key={field.label}
            >
              <span className="mb-2 block text-sm text-gray-darkCharcoal">
                {field.label}
              </span>
              {field.textarea ? (
                <>
                  <textarea
                    className="min-h-[128px] w-full resize-y rounded-lg border border-[#dbe3ec] px-3 py-3 text-sm outline-none placeholder:text-[#b8c2ce] focus:border-[#b92b26] focus:ring-2 focus:ring-[#b92b2626]"
                    maxLength={FIELD_MAX_LENGTH[field.name]}
                    placeholder={field.placeholder}
                    {...register(field.name as keyof SafetyFormValues)}
                  />
                  {fieldError(errors, field.name) ? (
                    <span className="mt-1 block text-xs text-[#c34a43]">
                      {fieldError(errors, field.name)}
                    </span>
                  ) : null}
                </>
              ) : (
                <>
                  <input
                    className="h-11 w-full rounded-lg border border-[#dbe3ec] px-3 text-sm outline-none placeholder:text-[#b8c2ce] focus:border-[#b92b26] focus:ring-2 focus:ring-[#b92b2626]"
                    maxLength={FIELD_MAX_LENGTH[field.name]}
                    placeholder={field.placeholder}
                    type={field.name === "email" ? "email" : "text"}
                    {...register(field.name as keyof SafetyFormValues)}
                  />
                  {fieldError(errors, field.name) ? (
                    <span className="mt-1 block text-xs text-[#c34a43]">
                      {fieldError(errors, field.name)}
                    </span>
                  ) : null}
                </>
              )}
            </label>
          ))}
        </div>

        <label
          className="mt-5 flex items-start gap-3 text-xs font-medium leading-5 text-[#75849a]"
          data-motion="left"
        >
          <input
            className="mt-1 h-4 w-4 rounded border-[#9aa7b7]"
            type="checkbox"
            {...register("consent")}
          />
          <span>
            I consent to Dexa in Nigeria processing this information for review
            of this report, in accordance with the{" "}
            {/* New tab so a half-filled report isn't lost (TC-WEB-SAF-01). */}
            <a
              className="font-semibold text-[#b92b26] underline underline-offset-2"
              href="/privacy-notice"
              target="_blank"
              rel="noopener noreferrer"
            >
              privacy notice
            </a>
            .
            {fieldError(errors, "consent") ? (
              <span className="mt-1 block text-xs text-[#c34a43]">
                {fieldError(errors, "consent")}
              </span>
            ) : null}
          </span>
        </label>

        {feedbackMessage ? (
          <p
            className={`mt-5 rounded-lg px-4 py-3 text-sm ${
              status === "success"
                ? "bg-[#e8f6ee] text-[#197245]"
                : "bg-[#fde9e7] text-[#c34a43]"
            }`}
          >
            {feedbackMessage}
          </p>
        ) : null}

        {clientEnv.CAPTCHA_ENABLED ? (
          <div className="mt-6 flex justify-center">
            <div ref={recaptcha.containerRef} aria-label="reCAPTCHA" />
          </div>
        ) : null}

        <button
          className={`ds-btn ds-btn-md mt-6 w-full ${styles.button}`}
          disabled={status === "submitting"}
          type="submit"
        >
          {status === "submitting" ? "Submitting..." : "Submit"}
        </button>
      </form>
    </SafetyFormShell>
  );
}
