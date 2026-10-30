"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState, type ReactNode } from "react";
import { useForm, type FieldPath } from "react-hook-form";
import { isAxiosError } from "axios";
import { message as toast } from "antd";
import { z } from "zod";
import {
  createSafetyReportRequestSchema,
  safetyPatientGenderSchema,
} from "@repo/shared-schema";
import { Button } from "@repo/ui/button";
import { clientEnv } from "@/config/env";
import { useInlineRecaptcha } from "@/lib/recaptcha";
import { axiosInstance } from "@/utils/axios";

const reporterTypes = ["Patient", "Caregiver", "Healthcare professional"] as const;
type ReporterType = (typeof reporterTypes)[number];

const genderOptions = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
] as const;

// Stricter than the API: on this form the reporter must give contact and
// patient details. Initials are only asked for when someone else reports.
const formSchema = createSafetyReportRequestSchema
  .omit({ type: true, captchaToken: true })
  .extend({
    reporterType: z.enum(reporterTypes, {
      errorMap: () => ({ message: "Please select who is reporting." }),
    }),
    phone: z
      .string()
      .trim()
      .min(1, "Please enter a phone number.")
      .max(64, "Phone number must be 64 characters or fewer."),
    patientAge: z
      .number({ invalid_type_error: "Please enter the patient's age." })
      .int("Please enter the age in whole years.")
      .min(0, "Age cannot be negative.")
      .max(130, "Please enter a valid age."),
    patientGender: safetyPatientGenderSchema,
    consent: z.literal(true, {
      errorMap: () => ({ message: "Consent is required." }),
    }),
  });

type FormValues = z.infer<typeof formSchema>;

const stepOneFields: FieldPath<FormValues>[] = [
  "reporterType",
  "fullName",
  "email",
  "phone",
  "patientInitials",
  "patientAge",
  "patientGender",
  "productName",
  "batchNumber",
  "description",
];

const RECAPTCHA_ACTION = "safety_submit";

const inputClass =
  "h-11 w-full rounded-lg border border-navy-100 bg-white px-3 text-body-sm text-gray-darkCharcoal outline-none placeholder:text-gray-captionGray/70 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15";

function initialsOf(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("")
    .slice(0, 10);
}

function serverMessage(error: unknown) {
  if (isAxiosError(error)) {
    const data = error.response?.data as { error?: unknown } | undefined;
    if (error.response?.status === 429) {
      return "Too many submissions. Please wait a while and try again.";
    }
    if (typeof data?.error === "string" && data.error !== "Validation failed") {
      return data.error;
    }
  }
  return "We could not submit the form. Please check the required fields and try again.";
}

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="mb-5 border-b border-navy-100 pb-3 font-display text-body-md font-bold text-gray-darkCharcoal">
      {children}
    </h2>
  );
}

function Field({
  label,
  required,
  error,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <span className="mb-2 block text-body-sm font-medium text-gray-darkCharcoal">
        {label}
        {required ? <span className="text-brand-500">*</span> : null}
      </span>
      {children}
      {error ? <span className="mt-1 block text-body-xs text-brand-500">{error}</span> : null}
    </div>
  );
}

function ReviewRow({ label, value }: { label: string; value: string | number | null | undefined }) {
  return (
    <div className="grid gap-1">
      <span className="text-caption text-gray-captionGray">{label}</span>
      <span className="break-words text-body-sm text-gray-darkCharcoal">
        {value === null || value === undefined || value === "" ? "-" : value}
      </span>
    </div>
  );
}

export function SideEffectReportForm() {
  const [step, setStep] = useState<1 | 2>(1);
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const recaptcha = useInlineRecaptcha(RECAPTCHA_ACTION);
  const {
    register,
    reset,
    watch,
    trigger,
    setError,
    getValues,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      reporterType: "Patient",
      fullName: "",
      email: "",
      phone: "",
      patientInitials: "",
      patientAge: undefined,
      patientGender: undefined,
      productName: "",
      batchNumber: "",
      description: "",
      consent: false as unknown as true,
    },
  });

  const reporterType = watch("reporterType") as ReporterType;
  const isPatient = reporterType === "Patient";
  const reporterLabel = reporterType === "Healthcare professional" ? "Healthcare Professional" : reporterType;

  function requireInitials() {
    if (isPatient || getValues("patientInitials")?.trim()) return true;
    setError("patientInitials", { message: "Please enter the patient's initials." });
    return false;
  }

  async function goToReview() {
    const valid = await trigger(stepOneFields, { shouldFocus: true });
    if (!requireInitials() || !valid) return;
    setFeedbackMessage(null);
    setStep(2);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function onSubmit(values: FormValues) {
    if (!requireInitials()) {
      setStep(1);
      return;
    }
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
      await axiosInstance.post("/api/v1/public/safety/reports", {
        type: "side-effect",
        reporterType: values.reporterType,
        fullName: values.fullName,
        email: values.email,
        phone: values.phone,
        patientInitials: isPatient
          ? initialsOf(values.fullName)
          : values.patientInitials?.trim() || null,
        patientAge: values.patientAge,
        patientGender: values.patientGender,
        productName: values.productName,
        batchNumber: values.batchNumber?.trim() || null,
        description: values.description,
        consent: values.consent,
        captchaToken,
      });

      reset();
      setStep(1);
      setStatus("success");
      setFeedbackMessage("Thank you. Your submission has been received.");
      toast.success("Your report has been submitted.");
    } catch (error) {
      setStatus("error");
      setFeedbackMessage(serverMessage(error));
    }
  }

  const ageField = (
    <Field label="Patient Age" required error={errors.patientAge?.message}>
      <div className="relative">
        <input
          className={`${inputClass} pr-14`}
          inputMode="numeric"
          min={0}
          max={130}
          placeholder="Input patient age"
          type="number"
          {...register("patientAge", {
            // Also called with the stored null when the field remounts in the
            // other section; Number(null) would turn an empty age into 0.
            setValueAs: (value: string | number | null | undefined) =>
              value === "" || value === null || value === undefined ? null : Number(value),
          })}
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-body-sm text-gray-darkCharcoal">
          year
        </span>
      </div>
    </Field>
  );

  const genderField = (
    <Field label="Patient Gender" required error={errors.patientGender?.message}>
      <div className="grid grid-cols-2 gap-4">
        {genderOptions.map((option) => (
          <label className="flex items-center gap-2 text-body-sm text-gray-darkCharcoal" key={option.value}>
            <input
              className="h-4 w-4 accent-brand-500"
              type="radio"
              value={option.value}
              {...register("patientGender")}
            />
            {option.label}
          </label>
        ))}
      </div>
    </Field>
  );

  const contactFields = (
    <div className="grid gap-5 md:grid-cols-2">
      <Field label="Email" required error={errors.email?.message}>
        <input className={inputClass} placeholder="you@example.com" type="email" {...register("email")} />
      </Field>
      <Field label="Phone" required error={errors.phone?.message}>
        <input className={inputClass} placeholder="+234 123 456 7890" type="tel" {...register("phone")} />
      </Field>
    </div>
  );

  const values = getValues();

  return (
    <div className="mx-auto max-w-[840px]">
      <p className="mb-3 font-display text-body-md font-medium text-gray-darkCharcoal">
        Step {step}/2
      </p>

      <form
        className="rounded-lg border border-navy-100 bg-white p-7 shadow-[0_10px_24px_rgba(13,27,47,0.06)] max-md:p-5"
        onSubmit={handleSubmit(onSubmit)}
        noValidate
      >
        <div className={step === 1 ? "grid gap-8" : "hidden"}>
          <section>
            <SectionTitle>Reporter Detail</SectionTitle>
            <div className="grid gap-5">
              <Field label="Who is reporting?" required error={errors.reporterType?.message}>
                <div className="grid gap-3 sm:grid-cols-3">
                  {reporterTypes.map((type) => (
                    <label className="flex items-center gap-2 text-body-sm text-gray-darkCharcoal" key={type}>
                      <input
                        className="h-4 w-4 accent-brand-500"
                        type="radio"
                        value={type}
                        {...register("reporterType")}
                      />
                      {type}
                    </label>
                  ))}
                </div>
              </Field>

              <Field label={`${reporterLabel} Full name`} required error={errors.fullName?.message}>
                <input
                  className={inputClass}
                  placeholder={`Input ${reporterLabel.toLowerCase()} full name`}
                  {...register("fullName")}
                />
              </Field>

              {isPatient ? (
                <>
                  {ageField}
                  {genderField}
                </>
              ) : null}

              {contactFields}
            </div>
          </section>

          {isPatient ? null : (
            <section>
              <SectionTitle>Patient Detail</SectionTitle>
              <div className="grid gap-5">
                <Field label="Patient Initials" required error={errors.patientInitials?.message}>
                  <input
                    className={inputClass}
                    maxLength={10}
                    placeholder="e.g. AO"
                    {...register("patientInitials")}
                  />
                </Field>
                {ageField}
                {genderField}
              </div>
            </section>
          )}

          <section>
            <SectionTitle>Product Detail</SectionTitle>
            <div className="grid gap-5">
              <Field label="Product Name" required error={errors.productName?.message}>
                <input className={inputClass} placeholder="Input affected product" {...register("productName")} />
              </Field>
              <Field label="Batch / lot number (if known)" error={errors.batchNumber?.message}>
                <input className={inputClass} placeholder="Input number" {...register("batchNumber")} />
              </Field>
              <Field label="Description of suspected reaction" required error={errors.description?.message}>
                <textarea
                  className={`${inputClass} h-auto min-h-[128px] resize-y py-3`}
                  placeholder="Onset, duration, severity, action taken..."
                  {...register("description")}
                />
              </Field>
            </div>
          </section>

          <Button
            className="!h-11 w-full !rounded-full !font-semibold"
            onClick={() => void goToReview()}
            size="lg"
            variant="primary"
          >
            Continue
          </Button>
        </div>

        {step === 2 ? (
          <div className="grid gap-8">
            <section>
              <SectionTitle>Review Your Report</SectionTitle>
              <div className="grid gap-4 md:grid-cols-2">
                <ReviewRow label="Who is reporting?" value={values.reporterType} />
                <ReviewRow label={`${reporterLabel} Full name`} value={values.fullName} />
                <ReviewRow label="Email" value={values.email} />
                <ReviewRow label="Phone" value={values.phone} />
                {isPatient ? null : (
                  <ReviewRow label="Patient Initials" value={values.patientInitials} />
                )}
                <ReviewRow label="Patient Age" value={values.patientAge === undefined ? null : `${values.patientAge} year`} />
                <ReviewRow
                  label="Patient Gender"
                  value={genderOptions.find((option) => option.value === values.patientGender)?.label}
                />
                <ReviewRow label="Product Name" value={values.productName} />
                <ReviewRow label="Batch / lot number" value={values.batchNumber} />
              </div>
              <div className="mt-4">
                <ReviewRow label="Description of suspected reaction" value={values.description} />
              </div>
            </section>

            <label className="flex items-start gap-3 text-body-xs font-medium text-gray-captionGray">
              <input className="mt-1 h-4 w-4 accent-brand-500" type="checkbox" {...register("consent")} />
              <span>
                I consent to Dexa in Nigeria processing this information for review
                of this report, in accordance with the{" "}
                {/* New tab so a half-filled report isn't lost (TC-WEB-SAF-01). */}
                <a
                  className="font-semibold text-brand-500 underline underline-offset-2"
                  href="/privacy-notice"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  privacy notice
                </a>
                .
                {errors.consent?.message ? (
                  <span className="mt-1 block text-body-xs text-brand-500">{errors.consent.message}</span>
                ) : null}
              </span>
            </label>
          </div>
        ) : null}

        {feedbackMessage ? (
          <p
            className={`mt-5 rounded-lg px-4 py-3 text-body-sm ${
              status === "success" ? "bg-emerald-50 text-emerald-700" : "bg-brand-50 text-brand-500"
            }`}
          >
            {feedbackMessage}
          </p>
        ) : null}

        {/* Mounted on both steps: the widget renders once, on first mount. */}
        {clientEnv.CAPTCHA_ENABLED ? (
          <div className={step === 2 ? "mt-6 flex justify-center" : "hidden"}>
            <div ref={recaptcha.containerRef} aria-label="reCAPTCHA" />
          </div>
        ) : null}

        {step === 2 ? (
          <div className="mt-6 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <Button
              className="!h-11 !rounded-full !font-semibold"
              disabled={status === "submitting"}
              onClick={() => setStep(1)}
              size="lg"
              variant="outline"
            >
              Back
            </Button>
            <Button
              className="!h-11 !rounded-full !font-semibold"
              loading={status === "submitting"}
              size="lg"
              type="submit"
              variant="primary"
            >
              {status === "submitting" ? "Submitting..." : "Submit"}
            </Button>
          </div>
        ) : null}
      </form>
    </div>
  );
}
