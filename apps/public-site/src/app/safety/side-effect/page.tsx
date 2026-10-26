import type { Metadata } from "next";
import { SafetyPublicFormPage } from "../_components/SafetyPublicFormPage";

export const metadata: Metadata = {
  title: "Report a Side Effect | Dexa Nigeria",
  description: "Report a suspected side effect of a Dexa product.",
};

export default function SideEffectPage() {
  return (
    <SafetyPublicFormPage
      eyebrow="Safety"
      title="Report a suspected side effect."
      description="Tell us about a suspected adverse reaction to a Dexa product supplied in Nigeria."
      tone="brand"
      submission={{ kind: "report", type: "side-effect" }}
      fields={[
        { name: "fullName", label: "Full name", placeholder: "Your name" },
        { name: "email", label: "Email", placeholder: "you@example.com" },
        {
          name: "phone",
          label: "Phone (optional)",
          placeholder: "+234 123 456 7890",
          wide: true,
        },
        {
          name: "productName",
          label: "Product name",
          placeholder: "Affected product",
          wide: true,
        },
        {
          name: "batchNumber",
          label: "Batch / lot number (if known)",
          placeholder: "Input number",
          wide: true,
        },
        {
          name: "description",
          label: "Description of suspected reaction",
          placeholder: "Onset, duration, severity, action taken...",
          wide: true,
          textarea: true,
        },
      ]}
    />
  );
}
