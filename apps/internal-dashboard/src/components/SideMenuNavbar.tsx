import { Button } from "@repo/ui/button";
import { useMemo, useState } from "react";
import { LogoutOutlined } from "@ant-design/icons";
import { Menu, type MenuProps } from "antd";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuthSession } from "../hooks/useAuth";
import { useHcpRequestCounter } from "../hooks/hcp-requests";
import { useHcpMedicalInquiriesAwaitingReply } from "../hooks/hcp-medical-inquiries";
import {
  dashboardRoutes,
  dashboardSidebarSections,
  sidebarPathForLocation,
  visibleDashboardSidebarSections,
} from "../routes/dashboardRoutes";
import { publicLoginUrl } from "../lib/authRedirect";

type MenuItem = Required<MenuProps>["items"][number];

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
  // Menu count bubbles: path -> [count, screen-reader label].
  const menuBadges: Record<string, [number, string]> = {
    "/hcp-requests": [pendingHcpRequests, "pending HCP access requests"],
    "/hcp/medical-information": [
      medicalRequestsAwaitingReply,
      "medical information requests waiting for your response",
    ],
  };
  const [expandedKeys, setExpandedKeys] = useState<string[]>([]);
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
  const openKeys = [...new Set([...expandedKeys, ...activeParentKeys])];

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
                  label: (
                    <span className="flex min-w-0 items-center justify-between gap-2">
                      <span className="min-w-0">
                        {node.label ?? route.label}
                      </span>
                      {(menuBadges[route.path]?.[0] ?? 0) > 0 ? (
                        <span
                          className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[#b92b26] px-1.5 font-sans text-[11px] font-semibold leading-none text-white"
                          aria-label={`${menuBadges[route.path]![0]} ${menuBadges[route.path]![1]}`}
                        >
                          {menuBadges[route.path]![0] > 99
                            ? "99+"
                            : menuBadges[route.path]![0]}
                        </span>
                      ) : null}
                    </span>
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
                return [{ key: route.path, label: child.label ?? route.label }];
              },
            );

            if (visibleChildren.length === 0) return [];

            return [
              {
                key: node.key,
                icon: node.icon,
                label: node.label,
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
        onOpenChange={(keys) => setExpandedKeys(keys)}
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
