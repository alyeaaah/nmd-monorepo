import { Button } from "@repo/ui/button";
import React, { useEffect, useMemo, useState } from "react";
import { LogoutOutlined } from "@ant-design/icons";
import { Menu, type MenuProps } from "antd";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuthSession } from "../hooks/useAuth";
import { useHcpRequestCounter } from "../hooks/hcp-requests";
import { useHcpMedicalInquiriesAwaitingReply } from "../hooks/hcp-medical-inquiries";
import {
  useNewSafetyMedicalCount,
  useNewSafetyReportCount,
} from "../hooks/safety";
import {
  dashboardRoutes,
  dashboardSidebarSections,
  sidebarPathForLocation,
  visibleDashboardSidebarSections,
} from "../routes/dashboardRoutes";
import { publicLoginUrl } from "../lib/authRedirect";

type MenuItem = Required<MenuProps>["items"][number];

/** Count bubble; `soft` is the lighter style used on submenu items. */
function MenuBadge({
  count,
  label,
  soft = false,
}: {
  count: number;
  label: string;
  soft?: boolean;
}) {
  if (count <= 0) return null;
  return (
    <span
      className={`inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 font-sans text-[11px] font-semibold leading-none ${
        soft ? "bg-brand-100 text-brand-500" : "bg-[#b92b26] text-white"
      }`}
      aria-label={`${count} ${label}`}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

function labelWithBadge(text: React.ReactNode, badge: React.ReactNode) {
  return (
    <span className="flex min-w-0 items-center justify-between gap-2">
      <span className="min-w-0">{text}</span>
      {badge}
    </span>
  );
}

const routeByPath = new Map(
  dashboardRoutes.map((route) => [route.path, route]),
);

/**
 * SideMenuNavbar is intentionally app-local (apps/internal-dashboard), not
 * part of @repo/ui: it is specific to the dashboard's own routes/IA and has
 * no reuse value in public-site, unlike TopNavbar.
 */
type SideMenuNavbarProps = {
  onNavigate?: () => void;
};

export function SideMenuNavbar({ onNavigate }: SideMenuNavbarProps = {}) {
  const location = useLocation();
  const navigate = useNavigate();
  const { can, awaitsVerification, isLoading, signOut } = useAuthSession();
  const canViewHcpRequests = can("hcp_requests.view");
  const hcpRequestCounter = useHcpRequestCounter(canViewHcpRequests);
  const pendingHcpRequests = hcpRequestCounter.data?.data.pending ?? 0;
  const canViewOwnMedicalRequests = can("hcp_medical_information.view");
  const awaitingReply = useHcpMedicalInquiriesAwaitingReply(
    canViewOwnMedicalRequests,
  );
  const medicalRequestsAwaitingReply = awaitingReply.data?.meta.total ?? 0;
  const newSideEffects = useNewSafetyReportCount(
    "side-effect",
    can("safety_side_effects.view"),
  );
  const newQualityIssues = useNewSafetyReportCount(
    "quality-issue",
    can("safety_quality_issues.view"),
  );
  const newMedicalInformation = useNewSafetyMedicalCount(
    can("safety_medical_information.view"),
  );
  // Menu count bubbles: path -> [count, screen-reader label].
  const menuBadges: Record<string, [number, string]> = {
    "/hcp-requests": [pendingHcpRequests, "pending HCP access requests"],
    "/hcp/medical-information": [
      medicalRequestsAwaitingReply,
      "medical information requests waiting for your response",
    ],
    "/safety/side-effects": [newSideEffects, "new side effect reports"],
    "/safety/quality-issues": [newQualityIssues, "new quality issue reports"],
    "/safety/medical-information": [
      newMedicalInformation,
      "new medical information requests",
    ],
  };
  const activeSidebarPath = sidebarPathForLocation(location.pathname);
  const activeParentKeys = useMemo(
    () =>
      dashboardSidebarSections.flatMap((section) =>
        section.nodes.flatMap((node) => {
          if (node.type !== "parent") return [];
          return node.children.some((child) => child.path === activeSidebarPath)
            ? [node.key]
            : [];
        }),
      ),
    [activeSidebarPath],
  );
  // The group holding the current page opens on navigation, but stays
  // collapsible: the user's toggles are kept in the same state.
  const [openKeys, setOpenKeys] = useState<string[]>(activeParentKeys);
  useEffect(() => {
    setOpenKeys((keys) => [...new Set([...keys, ...activeParentKeys])]);
  }, [activeParentKeys]);

  const visibleItems: MenuProps["items"] = isLoading
    ? []
    : visibleDashboardSidebarSections(
        (permission) => can(permission) || awaitsVerification(permission),
      )
        .map((section) => {
          const children = section.nodes.flatMap((node): MenuItem[] => {
            if (node.type === "leaf") {
              const route = routeByPath.get(node.path);
              if (
                !route ||
                !(can(route.permission) || awaitsVerification(route.permission))
              )
                return [];
              return [
                {
                  key: route.path,
                  icon: route.icon,
                  label: labelWithBadge(
                    node.label ?? route.label,
                    menuBadges[route.path] ? (
                      <MenuBadge
                        count={menuBadges[route.path]![0]}
                        label={menuBadges[route.path]![1]}
                      />
                    ) : null,
                  ),
                },
              ];
            }

            const visibleChildren = node.children.flatMap(
              (child): MenuItem[] => {
                const route = routeByPath.get(child.path);
                if (
                  !route ||
                  !(
                    can(route.permission) ||
                    awaitsVerification(route.permission)
                  )
                )
                  return [];
                const badge = menuBadges[route.path];
                return [
                  {
                    key: route.path,
                    label: labelWithBadge(
                      child.label ?? route.label,
                      badge ? (
                        <MenuBadge count={badge[0]} label={badge[1]} soft />
                      ) : null,
                    ),
                  },
                ];
              },
            );

            if (visibleChildren.length === 0) return [];

            // A group's bubble is the sum of its visible children's counts.
            const groupCount = visibleChildren.reduce(
              (sum, item) => sum + (menuBadges[String(item?.key)]?.[0] ?? 0),
              0,
            );

            return [
              {
                key: node.key,
                icon: node.icon,
                // Plain text keeps antd's title wrapper. With a bubble the
                // design puts the chevron left of the bubble: the bubble is
                // pinned to the row's end (8px, lined up with bubbles on
                // single items) and the chevron sits 8px before it (8px +
                // 20px bubble + 8px = 36px), with the text kept clear of both.
                ...(groupCount > 0
                  ? {
                      className: [
                        "[&&>.ant-menu-submenu-title]:![padding-inline-end:54px]",
                        "[&&>.ant-menu-submenu-title>.ant-menu-submenu-arrow]:![inset-inline-end:36px]",
                      ].join(" "),
                      label: (
                        <>
                          {node.label}
                          <span className="absolute right-2 top-1/2 flex -translate-y-1/2">
                            <MenuBadge count={groupCount} label="new items" />
                          </span>
                        </>
                      ),
                    }
                  : { label: node.label }),
                children: visibleChildren,
              },
            ];
          });

          if (children.length === 0) return null;

          return {
            key: section.title,
            label: section.title,
            type: "group" as const,
            children,
          };
        })
        .filter(Boolean);

  const handleLogout = async () => {
    await signOut().catch(() => undefined);
    window.location.href = publicLoginUrl(undefined, { resetSession: true });
  };

  return (
    <div className="dashboard-sidebar">
      <Menu
        className="dashboard-sidebar-menu"
        mode="inline"
        selectedKeys={[activeSidebarPath]}
        openKeys={openKeys}
        onOpenChange={setOpenKeys}
        items={visibleItems}
        onClick={({ key }) => {
          navigate(String(key));
          onNavigate?.();
        }}
      />
      <Button
        variant="outline"
        size="lg"
        shape="round"
        className="m-4 !h-8 rounded-full border-brand-400 px-4 font-sans !text-caption !font-bold text-brand-400 hover:border-brand-500 hover:text-brand-500 focus:border-brand-500 focus:text-brand-500"
        icon={<LogoutOutlined />}
        onClick={handleLogout}
      >
        Logout
      </Button>
    </div>
  );
}
