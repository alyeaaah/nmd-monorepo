import type { Metadata } from "next";
import type { ReactNode } from "react";
import type {
  PublicJournalPreview,
  PublicPremiumContentPreview,
} from "@repo/shared-schema";
import { getPublicJournals, getPublicPremiumContents } from "@/lib/publicApi";
import Link from "next/link";
import {
  ArrowRightOutlined,
  BookOutlined,
  LockOutlined,
  LoginOutlined,
  ReadOutlined,
} from "@ant-design/icons";
import { PlaceholderImage } from "@repo/ui/placeholder-image";
import LayoutWrapper from "@/components/LayoutWrapper";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { IMAGES } from "@/utils/constants";
import { Bookmark } from "react-feather";

export const metadata: Metadata = {
  title: "HCP Access | Dexa Nigeria",
  description:
    "Access professional healthcare resources and premium content for verified healthcare professionals in Nigeria.",
};

const kicker =
  "m-0 mb-5 inline-flex items-center gap-4 font-[poppins] text-caption font-semibold uppercase text-white/70 before:block before:h-px before:w-10 before:bg-white/55";
const h1 = "text-heading-2 font-bold text-white";
const h2 = "text-heading-3 font-semibold text-brand-500";
const paragraph =
  "m-0 text-[14px] font-normal leading-5 tracking-[0.15px] text-gray-captionGray";
const primaryPill = "ds-btn ds-btn-lg ds-btn-primary max-md:w-full";
const navyPill = "ds-btn ds-btn-lg ds-btn-navy";
const outlinePill = "ds-btn ds-btn-md ds-btn-outline max-md:w-full";

function SectionHeader({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div className="text-center">
      <p className="text-caption font-medium uppercase mb-4 tracking-[0.4px] text-[#c8322b]">
        {eyebrow}
      </p>
      <h2 className="m-0 text-heading-3 font-semibold text-[#07315f]">
        {title}
      </h2>
    </div>
  );
}

function LockedNotice({
  tone,
  children,
}: {
  tone: "red" | "blue";
  children: ReactNode;
}) {
  return (
    <div
      className={`mx-auto inline-flex max-w-full items-center justify-center gap-2 rounded-md px-4 py-2 text-[14px] font-medium ${tone === "red"
        ? "bg-[#fff0ed] text-[#b92b26]"
        : "bg-[#eaf3ff] text-[#07315f]"
        }`}
    >
      <LockOutlined />
      <span>{children}</span>
    </div>
  );
}

function JournalCard({
  category,
  title,
  summary,
  author,
  publisher,
  year,
}: PublicJournalPreview) {
  return (
    <article className="relative min-h-[222px] overflow-hidden rounded-[12px] border-2 border-transparent bg-origin-border px-5 py-5 shadow-[0_18px_36px_rgba(21,49,78,0.04)] [background-clip:padding-box,border-box] [background-image:linear-gradient(#fff,#fff),linear-gradient(180deg,#A52823_0%,#FFFFFF_67.56%)] before:absolute before:inset-x-0 before:top-0 before:h-[92px] before:bg-[repeating-linear-gradient(105deg,rgba(200,50,43,0.12)_0,rgba(200,50,43,0.12)_1px,transparent_1px,transparent_9px)]">
      <div className="relative z-[1]">
        <div className="mb-3 flex items-center justify-between gap-4">
          <span className="rounded-full border border-[#c8322b] bg-white px-4 py-1 text-[10px] font-semibold uppercase leading-none tracking-[0.4px] text-[#c8322b]">
            {category ?? "Journal"}
          </span>
          <Bookmark className="text-[21px] text-[#c8322b]" />
        </div>
        <h3 className="m-0 line-clamp-2 text-heading-7 font-semibold font-manrope text-[#c8322b]">
          {title}
        </h3>
        <p className="mt-3 mb-0 line-clamp-3 text-[14px] font-normal leading-5 tracking-[0.15px] text-gray-captionGray">
          {summary}
        </p>
        <p className="mt-4 mb-0 text-[11px] font-medium tracking-[0.15px] text-[#07315f]">
          {author}
        </p>
        <p className="mt-3 mb-0 text-[11px] font-medium tracking-[0.15px] text-[#07315f]">
          {publisher}, {year}
        </p>
      </div>
    </article>
  );
}

function PremiumCard({
  title,
  summary,
  type,
  thumbnailUrl,
  durationMinutes,
  readingTimeMinutes,
}: PublicPremiumContentPreview) {
  const minutes = type === "VIDEO" ? durationMinutes : readingTimeMinutes;
  const meta = [
    type === "VIDEO" ? "Video" : "Article",
    minutes ? `${minutes} min` : null,
  ]
    .filter(Boolean)
    .join(" • ");
  return (
    <article className="overflow-hidden rounded-[12px] border-2 border-transparent bg-origin-border  bg-white shadow-[0_20px_44px_rgba(21,49,78,0.06)]">
      <div className="relative">
        {thumbnailUrl ? (
          <img
            src={thumbnailUrl}
            alt={title}
            className="h-[215px] w-full object-cover"
          />
        ) : (
          <PlaceholderImage label={title} variant="news" />
        )}
        <span className="absolute right-4 top-4 grid h-11 w-11 place-items-center rounded-full bg-white text-lg text-[#07315f] shadow-[0_8px_20px_rgba(21,49,78,0.12)]">
          <Bookmark />
        </span>
      </div>
      <div className="min-h-[215px] p-6">
        <h3 className="m-0 text-heading-7 font-semibold font-manrope text-[#07315f] line-clamp-2">
          {title}
        </h3>
        <p className="mt-4 mb-0 text-[14px] font-normal leading-5 tracking-[0.15px] text-gray-captionGray line-clamp-3">
          {summary}
        </p>
        <p className="mt-5 text-[11px] font-medium tracking-[0.15px] text-[#9ba8b7]">
          {meta}
        </p>
      </div>
    </article>
  );
}

export default async function HcpAccessPage() {
  const [journalsResult, premiumResult] = await Promise.allSettled([
    getPublicJournals(),
    getPublicPremiumContents(),
  ]);
  const journalCards =
    journalsResult.status === "fulfilled" ? journalsResult.value.data : [];
  const premiumCards =
    premiumResult.status === "fulfilled" ? premiumResult.value.data : [];
  for (const result of [journalsResult, premiumResult]) {
    if (result.status === "rejected")
      console.error("HCP resource previews unavailable", result.reason);
  }
  return (
    <div className="overflow-hidden bg-white">
      <section className="relative min-h-[515px] overflow-hidden bg-[#0b2245] text-white">
        <div className="absolute inset-y-0 right-0 w-[56%] max-lg:w-full">
          <img
            src={IMAGES.researchers}
            alt="Researchers reviewing clinical evidence"
            className="h-full w-full object-cover"
          />
        </div>
        <div className="absolute inset-0 bg-[linear-gradient(90deg,#414c79_0%,rgba(19,31,72,0.94)_36%,rgba(19,31,72,0.68)_64%,rgba(19,31,72,0.16)_100%)]" />
        <LayoutWrapper className="relative z-[1] py-[82px] max-md:py-16">
          <div className="w-[50%] max-lg:w-[60%] max-md:w-full">
            <p className={kicker}>Healthcare Professionals</p>
            <h1 className={h1}>
              Access for healthcare professionals in Nigeria.
            </h1>
            <p className="mt-6 text-body-md text-white/75">
              Some product information is intended only for healthcare
              professionals. Access is granted after Dexa verifies your
              professional registration - it is never granted automatically on
              sign-up.
            </p>
            <Link className={`${primaryPill} mt-10`} href="/auth/login?next=/">
              Sign In Or Create Account <ArrowRightOutlined />
            </Link>
          </div>
        </LayoutWrapper>
      </section>

      <section className="bg-[#f3f7fb] py-[64px] pb-[78px]">
        <LayoutWrapper>
          <SectionHeader
            eyebrow="Exclusive HCP Resource"
            title="Explore Our Journal Library"
          />
          <div className="mt-9 grid grid-cols-3 gap-6 max-lg:grid-cols-2 max-md:grid-cols-1">
            {journalCards.length === 0 ? (
              <p className="col-span-full text-center text-body-md text-gray-captionGray">
                {journalsResult.status === "rejected"
                  ? "Journals are temporarily unavailable. Please try again later."
                  : "Published journals will appear here soon."}
              </p>
            ) : null}
            {journalCards.map((card) => (
              <JournalCard key={card.id} {...card} />
            ))}
          </div>
          {/* <div className="-mt-7 text-center max-md:mt-6">
            <LockedNotice tone="red">Full access to clinical journals is available to verified HCPs</LockedNotice>
            <div className="mt-5">
              <Link className={navyPill} href="/auth/register?next=/hcp-access">
                Register For Full Access
              </Link>
            </div>
          </div> */}
        </LayoutWrapper>
      </section>

      <section className="bg-white py-[78px] pb-[88px]">
        <LayoutWrapper>
          <SectionHeader
            eyebrow="Premium HCP Content"
            title="Access Premium Content"
          />
          <div className="mt-9 grid grid-cols-3 gap-6 max-lg:grid-cols-2 max-md:grid-cols-1">
            {premiumCards.length === 0 ? (
              <p className="col-span-full text-center text-body-md text-gray-captionGray">
                {premiumResult.status === "rejected"
                  ? "Premium content is temporarily unavailable. Please try again later."
                  : "Published premium content will appear here soon."}
              </p>
            ) : null}
            {premiumCards.map((card) => (
              <PremiumCard key={card.id} {...card} />
            ))}
          </div>
          {/* <div className="-mt-7 text-center max-md:mt-6">
            <LockedNotice tone="blue">Full access to all premium content is available to verified HCPs</LockedNotice>
            <div className="mt-5">
              <Link className={navyPill} href="/auth/register?next=/hcp-access">
                Register For Full Access
              </Link>
            </div>
          </div> */}
        </LayoutWrapper>
      </section>

      <section className="bg-[#fff0f0]">
        <LayoutWrapper className="grid grid-cols-[minmax(0,1fr)_420px] items-center gap-12 py-[72px] max-lg:grid-cols-1">
          <div>
            <h2 className={`${h2} max-w-[420px]`}>
              Questions about professional access?
            </h2>
            <p className={`${paragraph} mt-5`}>
              Our team can help with account, verification and medical
              information enquiries.
            </p>
          </div>
          <div className="grid gap-4">
            <Link className={`${navyPill} w-full`} href="/contact">
              Contact Us <ArrowRightOutlined />
            </Link>
            <Link
              className={`${outlinePill} w-full`}
              href="/safety/medical-information"
            >
              Request Medical Information <ArrowRightOutlined />
            </Link>
          </div>
        </LayoutWrapper>
      </section>

      <SiteFooter />
    </div>
  );
}
