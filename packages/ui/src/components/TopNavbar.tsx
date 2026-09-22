import React from "react";
import { Layout, Menu, Avatar, Space, Dropdown, type MenuProps } from "antd";
import { UserOutlined, DownOutlined } from "@ant-design/icons";

const { Header } = Layout;

export interface TopNavbarItem {
  key: string;
  label: React.ReactNode;
  href?: string;
}

export interface TopNavbarUser {
  name: string;
  avatarUrl?: string;
}

export interface TopNavbarProps {
  /** Brand/logo slot — kept generic so each app can pass its own <Link>/<a>. */
  logo?: React.ReactNode;
  /** Nav items to render in the top menu. */
  items?: TopNavbarItem[];
  /** Currently active item key. Purely presentational — apps derive this from their own router. */
  activeKey?: string;
  /**
   * Render function for each item's clickable wrapper, so this package never
   * has to import next/link or react-router-dom directly (no framework
   * coupling, per the packages/ui boundary rule).
   */
  renderLink?: (item: TopNavbarItem, children: React.ReactNode) => React.ReactNode;
  /** Logged-in user info. Pass `undefined` to render a "Sign in" state instead. */
  user?: TopNavbarUser;
  /** Called when the user clicks "Sign out" in the user dropdown. */
  onSignOut?: () => void;
  /** Called when the user clicks "Sign in" (shown when `user` is undefined). */
  onSignIn?: () => void;
  /** Extra content rendered at the far right, before the user menu. */
  extra?: React.ReactNode;
}

/**
 * TopNavbar — stateless, controlled presentational component.
 *
 * IMPORTANT (boundary rule): this component does not fetch sessions,
 * does not read cookies, and does not know about routing. All state
 * (active route, current user, callbacks) is injected via props by the
 * consuming app (public-site or internal-dashboard).
 */
export function TopNavbar({
  logo,
  items = [],
  activeKey,
  renderLink,
  user,
  onSignOut,
  onSignIn,
  extra
}: TopNavbarProps) {
  const menuItems: MenuProps["items"] = items.map((item) => ({
    key: item.key,
    label: renderLink ? renderLink(item, item.label) : item.label
  }));

  const userMenuItems: MenuProps["items"] = [
    { key: "profile", label: "Profile" },
    { key: "settings", label: "Settings" },
    { type: "divider" },
    { key: "sign-out", label: "Sign out", onClick: onSignOut }
  ];

  return (
    <Header
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        borderBottom: "1px solid #f0f0f0",
        paddingInline: 24
      }}
    >
      <Space size={32} align="center">
        <div style={{ fontWeight: 700, fontSize: 18 }}>{logo}</div>
        <Menu
          mode="horizontal"
          selectedKeys={activeKey ? [activeKey] : []}
          items={menuItems}
          style={{ border: "none", minWidth: 300 }}
        />
      </Space>

      <Space size={16} align="center">
        {extra}
        {user ? (
          <Dropdown menu={{ items: userMenuItems }} trigger={["click"]}>
            <Space style={{ cursor: "pointer" }}>
              <Avatar src={user.avatarUrl} icon={!user.avatarUrl && <UserOutlined />} />
              <span>{user.name}</span>
              <DownOutlined style={{ fontSize: 10 }} />
            </Space>
          </Dropdown>
        ) : (
          <a onClick={onSignIn} style={{ cursor: "pointer" }}>
            Sign in
          </a>
        )}
      </Space>
    </Header>
  );
}

export default TopNavbar;
