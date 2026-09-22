import React from "react";
import { Menu } from "antd";
import { DashboardOutlined, TeamOutlined } from "@ant-design/icons";
import { useLocation, useNavigate } from "react-router-dom";

/**
 * SideMenuNavbar is intentionally app-local (apps/internal-dashboard), not
 * part of @repo/ui: it is specific to the dashboard's own routes/IA and has
 * no reuse value in public-site, unlike TopNavbar.
 */
const ITEMS = [
  { key: "/overview", icon: <DashboardOutlined />, label: "Overview" },
  { key: "/users", icon: <TeamOutlined />, label: "Users" }
];

export function SideMenuNavbar() {
  const location = useLocation();
  const navigate = useNavigate();

  return (
    <Menu
      mode="inline"
      style={{ height: "100%", borderRight: 0 }}
      selectedKeys={[location.pathname]}
      items={ITEMS}
      onClick={({ key }) => navigate(key)}
    />
  );
}
