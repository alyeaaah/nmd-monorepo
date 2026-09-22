"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { TopNavbar, type TopNavbarItem } from "@repo/ui";
import { useSession, type SessionUser } from "@repo/auth";

const NAV_ITEMS: TopNavbarItem[] = [
  { key: "/", label: "Home" },
  { key: "/pricing", label: "Pricing" },
  { key: "/about", label: "About" }
];

// This app owns the actual API call — @repo/auth only supplies the hook shape.
async function fetchCurrentUser(token: string): Promise<SessionUser | null> {
  const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/me`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!res.ok) return null;
  return res.json();
}

export function SiteNavbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, signOut } = useSession({ fetchCurrentUser });

  return (
    <TopNavbar
      logo={<Link href="/">MyCompany</Link>}
      items={NAV_ITEMS}
      activeKey={pathname ?? "/"}
      renderLink={(item, children) => <Link href={item.key}>{children}</Link>}
      user={user ? { name: user.name, avatarUrl: user.avatarUrl } : undefined}
      onSignIn={() => router.push("/login")}
      onSignOut={signOut}
    />
  );
}
