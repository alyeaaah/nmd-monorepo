import React from "react";
import { Layout, Menu, Avatar, Space, Dropdown, type MenuProps } from "antd";
import { UserOutlined, DownOutlined } from "@ant-design/icons";
import { PUBLIC_URL } from "../utils/constants";

const { Header } = Layout;

export const DEFAULT_TOP_NAV_ITEMS: TopNavbarItem[] = [
  { key: "/", label: "Home", url: PUBLIC_URL },
  {
    key: "/pricing", label: "Pricing", url: "/pricing", children: [
      { key: "/pricing/basic", label: "Basic", url: "/pricing/basic" },
      { key: "/pricing/premium", label: "Premium", url: "/pricing/premium" }
    ]
  },
  { key: "/about", label: "About", url: "/about" }
];

export interface TopNavbarItem {
  key: string;
  label: React.ReactNode;
  url?: string;
  href?: string;
  children?: TopNavbarItem[];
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
  const buildMenuItem = (item: TopNavbarItem): NonNullable<MenuProps["items"]>[number] => {
    if (item.children?.length) {
      return {
        key: item.key,
        label: (
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <span>{item.label}</span>
            <DownOutlined style={{ fontSize: 10 }} />
          </span>
        ),
        children: item.children.map(buildMenuItem)
      };
    }

    return {
      key: item.key,
      label: renderLink ? renderLink(item, item.label) : item.label
    };
  };

  const menuItems: MenuProps["items"] = items.map(buildMenuItem);
  const ctaButton = extra ?? (
    <button
      type="button"
      onClick={onSignIn}
      style={{
        border: "1px solid #c62828",
        background: "transparent",
        color: "#c62828",
        borderRadius: 999,
        padding: "12px 22px",
        fontSize: 20,
        fontWeight: 700,
        cursor: "pointer",
        lineHeight: 1.2
      }}
    >
      HCP Access
    </button>
  );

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
        borderBottom: "1px solid #ebebeb",
        background: "#f4f4f4",
        paddingInline: 28,
        height: 110,
        lineHeight: 1
      }}
    >
      <Space size={32} align="center" style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 700, fontSize: 32, lineHeight: 1, display: "flex", alignItems: "center" }}>{logo}</div>
        <Menu
          mode="horizontal"
          selectedKeys={activeKey ? [activeKey] : []}
          items={menuItems}
          style={{
            border: "none",
            background: "transparent",
            minWidth: 0,
            flex: 1,
            fontSize: 24,
            fontWeight: 600,
            lineHeight: "1.2",
            color: "#0a1d3d"
          }}
          overflowedIndicator={null}
        />
      </Space>

      <Space size={16} align="center" style={{ flexShrink: 0 }}>
        {ctaButton}
        {user ? (
          <Dropdown menu={{ items: userMenuItems }} trigger={["click"]}>
            <Space style={{ cursor: "pointer", color: "#0a1d3d" }}>
              <Avatar src={user.avatarUrl} icon={!user.avatarUrl && <UserOutlined />} />
              <span>{user.name}</span>
              <DownOutlined style={{ fontSize: 10 }} />
            </Space>
          </Dropdown>
        ) : null}
      </Space>
    </Header>
  );
}

export default TopNavbar;
