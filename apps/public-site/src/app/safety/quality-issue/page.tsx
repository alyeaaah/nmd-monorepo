import type { Metadata } from "next";
import { SafetyFormShell } from "../_components/SafetyFormShell";
import { SafetyReportForm } from "../_components/SafetyReportForm";

export const metadata: Metadata = {
  title: "Report a Product Quality Issue | Dexa Nigeria",
  description: "Report a quality problem with a Dexa product.",
};

export default function QualityIssuePage() {
  return (
    <SafetyFormShell
      eyebrow="Product Quality"
      title="Submit a product complaint."
      description="Raise a concern about the quality, packaging, or condition of a Dexa product supplied in Nigeria, including suspected counterfeit product."
      tone="brand"
    >
      <SafetyReportForm type="quality-issue" />
    </SafetyFormShell>
  );
}
