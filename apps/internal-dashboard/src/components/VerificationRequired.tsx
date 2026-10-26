import { LockOutlined } from "@ant-design/icons";
import { Link } from "react-router-dom";
import type { AuthUserDto } from "@repo/shared-schema";

type Status = AuthUserDto["hcpVerificationStatus"];

const copy: Record<NonNullable<Status> | "none", { title: string; body: string; cta: string }> = {
  none: {
    title: "Professional Verification Required",
    body: "Request professional access from your profile to unlock journals, premium content and spaces.",
    cta: "Request professional access",
  },
  not_submitted: {
    title: "Professional Verification Required",
    body: "Request professional access from your profile to unlock journals, premium content and spaces.",
    cta: "Request professional access",
  },
  pending: {
    title: "Access request under review",
    body: "Our team is reviewing your professional access request. This content unlocks as soon as it is approved.",
    cta: "View request status",
  },
  rejected: {
    title: "Professional access not approved",
    body: "Your professional access request was not approved. See the reason on your profile.",
    cta: "View profile",
  },
  verified: {
    title: "Professional Verification Required",
    body: "This content is not available to your account.",
    cta: "View profile",
  },
};

/** Shown in place of HCP content withheld until professional access is approved. */
export function VerificationRequired({ status, compact = false }: { status: Status; compact?: boolean }) {
  const text = copy[status ?? "none"];
  return (
    <div
      role="status"
      className={`flex flex-col items-center gap-3 rounded-xl border border-[#d9e2ea] bg-white text-center ${compact ? "p-6" : "px-6 py-14"}`}
    >
      <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#fdecea] text-[20px] text-[#b72b27]">
        <LockOutlined />
      </span>
      <h2 className="m-0 font-display text-[18px] font-semibold text-[#123966]">{text.title}</h2>
      <p className="m-0 max-w-md text-[13px] text-gray-captionGray">{text.body}</p>
      <Link
        to="/hcp/profile"
        className="inline-flex h-10 items-center rounded-full bg-[#b72b27] px-5 text-[13px] font-bold text-white hover:bg-[#9f221e]"
      >
        {text.cta}
      </Link>
    </div>
  );
}
