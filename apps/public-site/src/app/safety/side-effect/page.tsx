import type { Metadata } from "next";
import { SafetyFormShell } from "../_components/SafetyFormShell";
import { SafetyReportForm } from "../_components/SafetyReportForm";

export const metadata: Metadata = {
  title: "Report a Side Effect | Dexa Nigeria",
  description: "Report a suspected side effect of a Dexa product.",
};

export default function SideEffectPage() {
  return (
    <SafetyFormShell
      eyebrow="Safety"
      title="Report a suspected side effect."
      description="Tell us about a suspected adverse reaction to a Dexa product supplied in Nigeria."
      tone="brand"
    >
      <SafetyReportForm type="side-effect" />
    </SafetyFormShell>
  );
}
