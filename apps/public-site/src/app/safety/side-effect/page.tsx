import { SafetyPublicFormPage } from "../_components/SafetyPublicFormPage";

export default function SideEffectPage() {
  return (
    <SafetyPublicFormPage
      eyebrow="Safety"
      title="Report a suspected side effect."
      description="Tell us about a suspected adverse reaction to a Dexa product supplied in Nigeria."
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
