import type { Metadata } from "next";
import { SafetyPublicFormPage } from "../_components/SafetyPublicFormPage";

export const metadata: Metadata = {
  title: "Report a Product Quality Issue | Dexa Nigeria",
  description: "Report a quality problem with a Dexa product.",
};

export default function QualityIssuePage() {
  return (
    <SafetyPublicFormPage
      eyebrow="Product Quality"
      title="Submit a product complaint."
      description="Raise a concern about the quality, packaging, or condition of a Dexa product supplied in Nigeria, including suspected counterfeit product."
      tone="brand"
      submission={{ kind: "report", type: "quality-issue" }}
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
          label: "Description of issue",
          placeholder:
            "Packaging, appearance, quality concern, or counterfeit suspicion...",
          wide: true,
          textarea: true,
        },
      ]}
    />
  );
}
