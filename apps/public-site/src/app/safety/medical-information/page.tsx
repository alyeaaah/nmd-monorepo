import { SafetyPublicFormPage } from "../_components/SafetyPublicFormPage";

export default function MedicalInformationPage() {
  return (
    <SafetyPublicFormPage
      eyebrow="For Healthcare Professionals"
      title="Request medical information."
      description="This channel is intended for healthcare professionals in Nigeria seeking referenced information on the indication, dosing, or safety of a Dexa product."
      tone="navy"
      submission={{ kind: "medical" }}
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
          label: "Product of interest (optional)",
          placeholder: "Product name (if applicable)",
          wide: true,
        },
        {
          name: "question",
          label: "Your question",
          placeholder: "Be as specific as possible",
          wide: true,
          textarea: true,
        },
      ]}
    />
  );
}
