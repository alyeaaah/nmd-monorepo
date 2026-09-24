"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { IconLogo, TopNavbar } from "@repo/ui";

export function SiteNavbar() {
  const router = useRouter();
  const pathname = usePathname();

  return (
    <TopNavbar
      logo={
        <Link href="/" style={{ display: "inline-flex", alignItems: "center" }} className="flex w-auto" aria-label="Dexa Nigeria home">
          <IconLogo className="!max-h-12 w-auto object-contain" height={"100%"} />
        </Link>
      }
      activeKey={pathname ?? "/"}
      renderLink={(item, children) => <Link href={item.url ?? item.href ?? item.key}>{children}</Link>}
      onSignIn={() => router.push("/hcp-access")}
    />
  );
}
