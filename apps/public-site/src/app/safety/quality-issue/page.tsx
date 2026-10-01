import { SafetyPublicFormPage } from "../_components/SafetyPublicFormPage";

export default function QualityIssuePage() {
  return (
    <SafetyPublicFormPage
      eyebrow="Product Quality"
      title="Submit a product complaint."
      description="Raise a concern about the quality, packaging, or condition of a Dexa product supplied in Nigeria, including suspected counterfeit product."
      tone="brand"
      fields={[
        { label: "Full name", placeholder: "Your name" },
        { label: "Email", placeholder: "you@example.com" },
        { label: "Phone (optional)", placeholder: "+234 123 456 7890", wide: true },
        { label: "Product name", placeholder: "Affected product", wide: true },
        { label: "Batch / lot number (if known)", placeholder: "Input number", wide: true },
        { label: "Description of suspected reaction", placeholder: "Onset, duration, severity, action taken...", wide: true, textarea: true }
      ]}
    />
  );
}
