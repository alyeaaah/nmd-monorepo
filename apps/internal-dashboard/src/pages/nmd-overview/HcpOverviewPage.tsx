import {
  ArrowRightOutlined,
  UserOutlined,
} from "@ant-design/icons";
import { Card, Typography } from "antd";
import type React from "react";
import { Link } from "react-router-dom";
import { useAuthSession } from "../../hooks/useAuth";
import { VerificationRequired } from "../../components/VerificationRequired";

const { Paragraph, Text, Title } = Typography;

const cardClass =
  "!rounded-xl !border-[#d9e2ea] shadow-[0_10px_24px_rgba(15,23,42,0.03)]";

function QuickLink({
  to,
  icon,
  title,
  description,
}: {
  to: string;
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <Link
      to={to}
      className="grid gap-2 rounded-lg bg-[#f2f6fc] px-5 py-4 transition hover:bg-[#eaf1fb]"
    >
      <span className="text-heading-6 text-[#123966]">{icon}</span>
      <Text className="!text-body-md font-semibold text-[#123966]">{title}</Text>
      <Paragraph className="!mb-0 !text-body-sm text-slate-500">
        {description}
      </Paragraph>
      <span className="inline-flex items-center gap-2 !text-body-sm font-semibold text-[#b72b27]">
        Open <ArrowRightOutlined />
      </span>
    </Link>
  );
}

export function HcpOverviewPage() {
  const { user, can } = useAuthSession();
  const nmdVerificationStatus = user?.nmdVerificationStatus ?? null;
  // NMD content unlocks with an approved professional-access request.
  const contentUnlocked = user?.nmdVerificationStatus === "verified";

  const links = [
    can("nmd_profile.view") && {
      to: "/nmd/profile",
      icon: <UserOutlined />,
      title: "Profile",
      description: "Keep your professional details up to date.",
    },
  ].filter(Boolean) as React.ComponentProps<typeof QuickLink>[];

  return (
    <div className="grid gap-6">
      <Card className={cardClass}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Title level={2} className="!mb-0 !text-heading-5 !text-[#123966]">
            Hi, {user?.name ?? "there"}
          </Title>
          {contentUnlocked ? (
            <span className="rounded-full border border-[#43c6a8] bg-[#ecfffa] px-4 py-2 text-caption font-semibold text-[#35a98e]">
              Verified professional
            </span>
          ) : (
            <span className="rounded-full border border-[#f0c36d] bg-[#fff8e8] px-4 py-2 text-caption font-semibold text-[#a86b00]">
              {nmdVerificationStatus === "pending"
                ? "Verification under review"
                : nmdVerificationStatus === "rejected"
                  ? "Verification not approved"
                  : "Not verified"}
            </span>
          )}
        </div>
      </Card>

      {!contentUnlocked ? (
        <VerificationRequired status={nmdVerificationStatus} />
      ) : null}

      {links.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {links.map((link) => (
            <QuickLink key={link.to} {...link} />
          ))}
        </div>
      ) : null}
    </div>
  );
}
