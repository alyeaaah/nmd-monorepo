import { Button } from "@repo/ui/button";
import React, { useEffect, useMemo, useState } from "react";
import { LogoutOutlined } from "@ant-design/icons";
import { Menu, type MenuProps } from "antd";
import { useLocation, useNavigate } from "react-router-dom";
import { useCatalogVisibility } from "../hooks/catalog/visibility";
import { useAuthSession } from "../hooks/useAuth";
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
  const { can, isAdministrator, isLoading, signOut } = useAuthSession();
  const { visible: showProducts } = useCatalogVisibility();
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
        can,
        isAdministrator,
        showProducts,
      )
        .map((section) => {
          const children = section.nodes.flatMap((node): MenuItem[] => {
            if (node.type === "leaf") {
              const route = routeByPath.get(node.path);
              if (
                !route ||
                !can(route.permission)
              )
                return [];
              return [
                {
                  key: route.path,
                  icon: route.icon,
                  label: node.label ?? route.label,
                },
              ];
            }

            const visibleChildren = node.children.flatMap(
              (child): MenuItem[] => {
                const route = routeByPath.get(child.path);
                if (
                  !route ||
                  !(
                    route.path === "/settings" ? isAdministrator : can(route.permission)
                  )
                )
                  return [];
                return [
                  {
                    key: route.path,
                    label: child.label ?? route.label,
                  },
                ];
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
