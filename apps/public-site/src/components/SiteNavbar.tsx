"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { TopNavbar, type TopNavbarItem } from "@repo/ui";
import { useAuthSession } from "@/hooks/auth";

const NAV_ITEMS: TopNavbarItem[] = [
  { key: "/", label: "Home" },
  { key: "/pricing", label: "Pricing" },
  { key: "/about", label: "About" }
];

export function SiteNavbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, signOut } = useAuthSession();

  return (
    <TopNavbar
      logo={<Link href="/">MyCompany</Link>}
      items={NAV_ITEMS}
      activeKey={pathname ?? "/"}
      renderLink={(item, children) => <Link href={item.url ?? item.href ?? item.key}>{children}</Link>}
      user={user ? { name: user.name, avatarUrl: user.avatarUrl ?? undefined } : undefined}
      onSignIn={() => router.push("/auth/login")}
      onSignOut={signOut}
    />
  );
}
