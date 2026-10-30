"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState, type DragEvent, type ReactNode } from "react";
import { useForm, type FieldPath } from "react-hook-form";
import axios, { isAxiosError } from "axios";
import { message as toast } from "antd";
import { FileText, UploadCloud, X } from "react-feather";
import { z } from "zod";
import {
  SAFETY_ATTACHMENT_EXTENSIONS,
  SAFETY_ATTACHMENT_MAX_BYTES,
  SAFETY_ATTACHMENT_MAX_FILES,
  createSafetyReportRequestSchema,
  safetyPatientGenderSchema,
  type SafetyReportType,
  type SafetyUploadDto,
} from "@repo/shared-schema";
import { Button } from "@repo/ui/button";
import { clientEnv } from "@/config/env";
import { useInlineRecaptcha } from "@/lib/recaptcha";
import { axiosInstance } from "@/utils/axios";

const reporterTypes = ["Patient", "Caregiver"] as const;

const genderOptions = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
] as const;

// Same limits as the API schema; repeated on the inputs as maxLength.
const MAX_LENGTH = {
  fullName: 160,
  email: 255,
  phone: 64,
  patientInitials: 10,
  productName: 255,
  batchNumber: 120,
  description: 5000,
} as const;

const copy: Record<
  SafetyReportType,
  { descriptionLabel: string; descriptionPlaceholder: string; attachmentRequired: boolean }
> = {
  "side-effect": {
    descriptionLabel: "Description of suspected reaction",
    descriptionPlaceholder: "Onset, duration, severity, action taken...",
    attachmentRequired: false,
  },
  "quality-issue": {
    descriptionLabel: "Description of quality issue",
    descriptionPlaceholder: "What is wrong with the product, its packaging or condition...",
    attachmentRequired: true,
  },
};

// Stricter than the API: on these forms the reporter must give contact and
// patient details. Initials are only asked for when a caregiver reports.
const formSchema = createSafetyReportRequestSchema
  .omit({ type: true, captchaToken: true, attachmentTokens: true })
  .extend({
    reporterType: z.enum(reporterTypes, {
      errorMap: () => ({ message: "Please select who is reporting." }),
    }),
    phone: z
      .string()
      .trim()
      .min(1, "Please enter a phone number.")
      .max(MAX_LENGTH.phone, "Phone number must be 64 characters or fewer.")
      .regex(/^[0-9+\-()\s]*$/, "Phone number can only contain digits, spaces and + - ( )."),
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

type UploadItem = {
  id: string;
  file: File;
  status: "uploading" | "done" | "error";
  progress: number;
  uploadToken?: string;
  error?: string;
};

const RECAPTCHA_ACTION = "safety_submit";
const ACCEPT = ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png";

const inputClass =
  "h-11 w-full rounded-lg border border-navy-100 bg-white px-3 text-body-sm text-gray-darkCharcoal outline-none placeholder:text-gray-captionGray/70 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15";

function initialsOf(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("")
    .slice(0, MAX_LENGTH.patientInitials);
}

function formatBytes(bytes: number) {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function fileProblem(file: File) {
  const extension = file.name.toLowerCase().split(".").pop() ?? "";
  if (!(SAFETY_ATTACHMENT_EXTENSIONS as readonly string[]).includes(extension)) {
    return "Only PDF, JPG, JPEG and PNG files are allowed.";
  }
  if (file.size === 0) return "This file is empty.";
  if (file.size > SAFETY_ATTACHMENT_MAX_BYTES) return "Each file must be 5MB or smaller.";
  return null;
}

function serverMessage(error: unknown, fallback: string) {
  if (isAxiosError(error)) {
    const data = error.response?.data as { error?: unknown } | undefined;
    if (error.response?.status === 429) {
      return "Too many attempts. Please wait a while and try again.";
    }
    if (typeof data?.error === "string" && data.error !== "Validation failed") {
      return data.error;
    }
  }
  return fallback;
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

export function SafetyReportForm({ type }: { type: SafetyReportType }) {
  const text = copy[type];
  const [step, setStep] = useState<1 | 2>(1);
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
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

  const isPatient = watch("reporterType") === "Patient";
  const person = isPatient ? "Patient" : "Caregiver";
  const contactPrefix = isPatient ? "" : "Caregiver ";
  const activeUploads = uploads.filter((item) => item.status !== "error");
  const uploading = uploads.some((item) => item.status === "uploading");

  function updateUpload(id: string, patch: Partial<UploadItem>) {
    setUploads((items) => items.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  async function startUpload(item: UploadItem) {
    try {
      const captchaToken = await recaptcha.getToken();
      const slot = await axiosInstance.post<{ data: SafetyUploadDto }>(
        "/api/v1/public/safety/uploads",
        { fileName: item.file.name, byteSize: item.file.size, captchaToken },
      );
      const { uploadUrl, fields, uploadToken } = slot.data.data;

      const body = new FormData();
      for (const [key, value] of Object.entries(fields)) body.append(key, value);
      body.append("file", item.file);
      // Straight to storage, without our cookies.
      await axios.post(uploadUrl, body, {
        onUploadProgress: (event) => {
          if (event.total) {
            updateUpload(item.id, { progress: Math.round((event.loaded / event.total) * 100) });
          }
        },
      });
      updateUpload(item.id, { status: "done", progress: 100, uploadToken });
    } catch (error) {
      updateUpload(item.id, {
        status: "error",
        error: serverMessage(error, "Upload failed. Please try again."),
      });
    }
  }

  function addFiles(files: FileList | null) {
    if (!files?.length) return;
    setAttachmentError(null);
    const room = SAFETY_ATTACHMENT_MAX_FILES - activeUploads.length;
    const picked = Array.from(files);
    if (picked.length > room) {
      setAttachmentError(`You can attach up to ${SAFETY_ATTACHMENT_MAX_FILES} files.`);
    }

    const accepted: UploadItem[] = [];
    for (const file of picked.slice(0, Math.max(0, room))) {
      const problem = fileProblem(file);
      if (problem) {
        setAttachmentError(`${file.name}: ${problem}`);
        continue;
      }
      accepted.push({ id: crypto.randomUUID(), file, status: "uploading", progress: 0 });
    }
    setUploads((items) => [...items, ...accepted]);
    accepted.forEach((item) => void startUpload(item));
  }

  function removeUpload(id: string) {
    // An uploaded but unsubmitted file is deleted by the backend's daily cleanup.
    setUploads((items) => items.filter((item) => item.id !== id));
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    addFiles(event.dataTransfer.files);
  }

  function requireInitials() {
    if (isPatient || getValues("patientInitials")?.trim()) return true;
    setError("patientInitials", { message: "Please enter the patient's initials." });
    return false;
  }

  async function goToStepTwo() {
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
    if (uploading) {
      setAttachmentError("Please wait for the files to finish uploading.");
      return;
    }
    const attachmentTokens = uploads.flatMap((item) =>
      item.status === "done" && item.uploadToken ? [item.uploadToken] : [],
    );
    if (text.attachmentRequired && attachmentTokens.length === 0) {
      setAttachmentError("Please attach at least one supporting file.");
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
        type,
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
        attachmentTokens,
        consent: values.consent,
        captchaToken,
      });

      reset();
      setUploads([]);
      setStep(1);
      setStatus("success");
      setFeedbackMessage("Thank you. Your submission has been received.");
      toast.success("Your report has been submitted.");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      setStatus("error");
      setFeedbackMessage(
        serverMessage(
          error,
          "We could not submit the form. Please check the required fields and try again.",
        ),
      );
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
                <div className="grid grid-cols-2 gap-4">
                  {reporterTypes.map((reporter) => (
                    <label className="flex items-center gap-2 text-body-sm text-gray-darkCharcoal" key={reporter}>
                      <input
                        className="h-4 w-4 accent-brand-500"
                        type="radio"
                        value={reporter}
                        {...register("reporterType")}
                      />
                      {reporter}
                    </label>
                  ))}
                </div>
              </Field>

              <Field label={`${person} Full name`} required error={errors.fullName?.message}>
                <input
                  className={inputClass}
                  maxLength={MAX_LENGTH.fullName}
                  placeholder={`Input ${person.toLowerCase()} full name`}
                  {...register("fullName")}
                />
              </Field>

              {isPatient ? (
                <>
                  {ageField}
                  {genderField}
                </>
              ) : null}

              <div className="grid gap-5 md:grid-cols-2">
                <Field label={`${contactPrefix}Email`} required error={errors.email?.message}>
                  <input
                    className={inputClass}
                    maxLength={MAX_LENGTH.email}
                    placeholder="you@example.com"
                    type="email"
                    {...register("email")}
                  />
                </Field>
                <Field label={`${contactPrefix}Phone`} required error={errors.phone?.message}>
                  <input
                    className={inputClass}
                    maxLength={MAX_LENGTH.phone}
                    placeholder="+234 123 456 7890"
                    type="tel"
                    {...register("phone")}
                  />
                </Field>
              </div>
            </div>
          </section>

          {isPatient ? null : (
            <section>
              <SectionTitle>Patient Detail</SectionTitle>
              <div className="grid gap-5">
                <Field label="Initial Patient" required error={errors.patientInitials?.message}>
                  <input
                    className={inputClass}
                    maxLength={MAX_LENGTH.patientInitials}
                    placeholder="Input initial patient"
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
                <input
                  className={inputClass}
                  maxLength={MAX_LENGTH.productName}
                  placeholder="Input affected product"
                  {...register("productName")}
                />
              </Field>
              <Field label="Batch / lot number (if known)" error={errors.batchNumber?.message}>
                <input
                  className={inputClass}
                  maxLength={MAX_LENGTH.batchNumber}
                  placeholder="Input number"
                  {...register("batchNumber")}
                />
              </Field>
              <Field label={text.descriptionLabel} required error={errors.description?.message}>
                <textarea
                  className={`${inputClass} h-auto min-h-[128px] resize-y py-3`}
                  maxLength={MAX_LENGTH.description}
                  placeholder={text.descriptionPlaceholder}
                  {...register("description")}
                />
              </Field>
            </div>
          </section>

          <Button
            className="!h-11 w-full !rounded-full !font-semibold"
            onClick={() => void goToStepTwo()}
            size="lg"
            variant="primary"
          >
            Continue
          </Button>
        </div>

        {step === 2 ? (
          <div className="grid gap-6">
            <section>
              <SectionTitle>Supporting File</SectionTitle>
              <p className="mb-5 text-body-md text-gray-darkCharcoal">
                Please upload supporting files (e.g., photos of the products used,
                examination results, and other relevant documents).
              </p>
              <Field label="Attachment" required={text.attachmentRequired} error={attachmentError ?? undefined}>
                <label
                  className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed px-4 py-8 text-center transition-colors focus-within:ring-2 focus-within:ring-brand-500/30 ${
                    dragging ? "border-brand-500 bg-brand-100" : "border-brand-300 bg-brand-50"
                  } ${activeUploads.length >= SAFETY_ATTACHMENT_MAX_FILES ? "pointer-events-none opacity-60" : ""}`}
                  onDragLeave={() => setDragging(false)}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setDragging(true);
                  }}
                  onDrop={onDrop}
                >
                  <UploadCloud aria-hidden="true" className="h-5 w-5 text-brand-500" />
                  <span className="text-body-sm font-semibold text-brand-500">
                    Click to upload or drag and drop
                  </span>
                  <span className="text-caption text-gray-captionGray">
                    PDF, JPG, JPEG, PNG up to 5MB (max {SAFETY_ATTACHMENT_MAX_FILES} files)
                  </span>
                  <input
                    accept={ACCEPT}
                    className="sr-only"
                    disabled={activeUploads.length >= SAFETY_ATTACHMENT_MAX_FILES}
                    multiple
                    onChange={(event) => {
                      addFiles(event.target.files);
                      event.target.value = "";
                    }}
                    type="file"
                  />
                </label>
              </Field>

              {uploads.length ? (
                <ul className="mt-4 grid gap-2">
                  {uploads.map((item) => (
                    <li
                      className="flex items-center gap-3 rounded-lg border border-navy-100 px-3 py-2"
                      key={item.id}
                    >
                      <FileText aria-hidden="true" className="h-5 w-5 shrink-0 text-brand-500" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-body-sm text-gray-darkCharcoal">{item.file.name}</p>
                        <p
                          className={`text-caption ${
                            item.status === "error" ? "text-brand-500" : "text-gray-captionGray"
                          }`}
                        >
                          {item.status === "error"
                            ? item.error
                            : item.status === "uploading"
                              ? `Uploading… ${item.progress}%`
                              : formatBytes(item.file.size)}
                        </p>
                        {item.status === "uploading" ? (
                          <progress
                            aria-label={`Uploading ${item.file.name}`}
                            className="mt-1 block h-1 w-full appearance-none overflow-hidden rounded-full [&::-moz-progress-bar]:bg-brand-500 [&::-webkit-progress-bar]:bg-navy-100 [&::-webkit-progress-value]:bg-brand-500"
                            max={100}
                            value={item.progress}
                          />
                        ) : null}
                      </div>
                      <Button
                        aria-label={`Remove ${item.file.name}`}
                        className="!h-8 !w-8 !min-w-8 !px-0"
                        icon={<X className="h-4 w-4" />}
                        onClick={() => removeUpload(item.id)}
                        shape="circle"
                        size="sm"
                        variant="ghost"
                      />
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>

            <label className="flex items-start gap-3 text-body-xs font-medium text-gray-captionGray">
              <input className="mt-1 h-4 w-4 accent-brand-500" type="checkbox" {...register("consent")} />
              <span>
                I consent to Dexa in Nigeria processing this information for review
                of this report, in accordance with the{" "}
                {/* New tab so a half-filled report isn't lost (TC-WEB-SAF-01). */}
                <a
                  className="font-semibold text-navy-500 underline underline-offset-2"
                  href="/privacy-notice"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  privacy notice
                </a>
                .<span className="text-brand-500">*</span>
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
          <div className="mt-6 grid grid-cols-2 gap-4">
            <Button
              className="!h-11 !rounded-full !border-brand-500 !font-semibold !text-brand-500"
              disabled={status === "submitting"}
              onClick={() => setStep(1)}
              size="lg"
              variant="outline"
            >
              Back
            </Button>
            <Button
              className="!h-11 !rounded-full !font-semibold"
              disabled={uploading}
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
