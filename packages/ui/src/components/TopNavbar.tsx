import React from "react";
import { Avatar, Dropdown, Space, type MenuProps } from "antd";
import { DownOutlined, UserOutlined } from "@ant-design/icons";
import { PUBLIC_URL } from "../utils/constants";

/**
 * Build the default top-nav items against a base public-site URL. The base URL
 * is env-driven (each app passes its own origin), so cross-app links resolve
 * correctly in dev and in every deployed environment.
 */
export function buildDefaultTopNavItems(baseUrl: string = PUBLIC_URL): TopNavbarItem[] {
  const root = baseUrl.replace(/\/$/, "");
  return [
    {
      key: "#about", href: "#about", label: "About Us", url: `${root}/#`, children: [
        { key: "/about/dexa-nigeria", label: "Dexa in Nigeria", url: `${root}/about/dexa-nigeria`, separator: true },
        { key: "/about/dexa-international", label: "Dexa International", url: `${root}/about/dexa-international` },
      ]
    },
    { key: "/products", href: "/products", label: "Products", url: `${root}/products` },
    { key: "/science-quality", label: "Science & Quality", url: `${root}/science-quality` },
    { key: "/our-impact", label: "Our Impact", url: `${root}/our-impact` },
    { key: "/news", href: "/news", label: "News & Insights", url: `${root}/news` },
    {
      key: "#safety", href: "#safety", label: "Safety", url: `${root}/#`, children: [
        { key: "/side-effect", label: "Report a Side Effect", url: `${root}/safety/side-effect`, separator: true },
        { key: "/quality-issue", label: "Report Quality Issue", url: `${root}/safety/quality-issue`, separator: true },
        { key: "/medical-information", label: "Request Medical Information", url: `${root}/safety/medical-information` },
      ]
    },
    { key: "/contact", label: "Contact", url: `${root}/contact` }
  ];
}

export const DEFAULT_TOP_NAV_ITEMS: TopNavbarItem[] = buildDefaultTopNavItems();

export interface TopNavbarItem {
  key: string;
  label: React.ReactNode;
  url?: string;
  href?: string;
  children?: TopNavbarItem[];
  separator?: boolean;
}

export interface TopNavbarUser {
  name: string;
  avatarUrl?: string;
}

export interface TopNavbarProps {
  /** Brand/logo slot kept generic so each app can pass its own router link. */
  logo?: React.ReactNode;
  /** Nav items to render in the top menu. */
  items?: TopNavbarItem[];
  /**
   * Base URL of the public site, used to build full cross-app nav links when
   * `items` is omitted. Each app should pass its own env-derived origin
   * (e.g. `clientEnv` / `env.VITE_PUBLIC_URL`).
   */
  publicUrl?: string;
  /** Currently active item key. */
  activeKey?: string;
  /** Framework-specific link wrapper supplied by the consuming app. */
  renderLink?: (item: TopNavbarItem, children: React.ReactNode) => React.ReactNode;
  /** Logged-in user info. */
  user?: TopNavbarUser;
  /** Called when the user clicks "Sign out" in the user dropdown. */
  onSignOut?: () => void;
  /** Called when the user clicks "HCP Access". */
  onSignIn?: () => void;
  /** Extra content rendered at the far right instead of the default HCP button. */
  extra?: React.ReactNode;
  /** Optional app-specific content wrapper, for apps that own their page gutters. */
  renderContentWrapper?: (children: React.ReactNode) => React.ReactNode;
}

export function TopNavbar({
  logo,
  items,
  publicUrl,
  activeKey,
  renderLink,
  user,
  onSignOut,
  onSignIn,
  extra,
  renderContentWrapper
}: TopNavbarProps) {
  const navItems = items ?? (publicUrl ? buildDefaultTopNavItems(publicUrl) : DEFAULT_TOP_NAV_ITEMS);
  const renderNavItem = (item: TopNavbarItem) => {
    const isActive = activeKey === item.key || activeKey === item.url || activeKey === item.href;
    const hasDropdown = Boolean(item.children?.length);
    const linkClass = `inline-flex items-center gap-1 whitespace-nowrap align-middle font-display !text-[16px] font-semibold leading-[23.8px] tracking-normal ${isActive ? "text-[#c8322b]" : ""
      }`;
    const content = (
      <>
        <span>{item.label}</span>
        {hasDropdown ? <DownOutlined /> : null}
      </>
    );

    if (hasDropdown) {
      const dropdownItems: NonNullable<MenuProps["items"]> = [];

      item.children?.forEach((child) => {
        dropdownItems.push({
          key: child.key,
          className: "!h-[50px]",
          label: renderLink ? (
            renderLink(child, child.label)
          ) : (
            <a href={child.url ?? child.href ?? child.key}>{child.label}</a>
          )
        });

        if (child.separator) {
          dropdownItems.push({
            key: `${child.key}-separator`,
            type: "divider"
          });
        }
      });

      return (
        <Dropdown key={item.key} menu={{ items: dropdownItems }} trigger={["hover", "click"]}>
          <button className={`${linkClass} border-0 bg-transparent p-0 text-left text-inherit cursor-pointer`} type="button">
            {content}
          </button>
        </Dropdown>
      );
    }

    return (
      <React.Fragment key={item.key}>
        {renderLink ? (
          renderLink(item, <span className={linkClass}>{content}</span>)
        ) : (
          <a
            className={linkClass}
            href={item.url ?? item.href ?? item.key}
          >
            {content}
          </a>
        )}
      </React.Fragment>
    );
  };

  const userMenuItems: MenuProps["items"] = [
    { key: "profile", label: "Profile" },
    { key: "settings", label: "Settings" },
    { type: "divider" },
    { key: "sign-out", label: "Sign out", onClick: onSignOut }
  ];

  const content = (
    <>
      <div className="inline-flex shrink-0 items-center [&_img]:h-auto [&_img]:w-[74px]">{logo}</div>

      <nav
        className="flex flex-1 items-center justify-center gap-8 text-[#15314e] [&_svg]:text-[9px] max-[1080px]:order-3 max-[1080px]:basis-full max-[1080px]:justify-start max-[1080px]:overflow-x-auto max-[1080px]:pb-1"
        aria-label="Primary navigation"
      >
        {navItems.map(renderNavItem)}
      </nav>

      <div className="inline-flex shrink-0 items-center gap-4">
        {extra ?? (
          <button
            className="ds-btn ds-btn-sm ds-btn-outline"
            type="button"
            onClick={onSignIn}
          >
            HCP Access
          </button>
        )}

        {user ? (
          <Dropdown menu={{ items: userMenuItems }} trigger={["click"]}>
            <Space className="cursor-pointer text-[13px] font-extrabold text-[#15314e] [&_svg]:text-[9px]">
              <Avatar src={user.avatarUrl} icon={!user.avatarUrl && <UserOutlined />} />
              <span>{user.name}</span>
              <DownOutlined />
            </Space>
          </Dropdown>
        ) : null}
      </div>
    </>
  );

  return (
    <header className="sticky top-0 z-20 border-b border-[#17304d14] bg-white/85 backdrop-blur-sm">
      {renderContentWrapper ? (
        renderContentWrapper(content)
      ) : (
        <div className="flex min-h-16 items-center justify-between gap-6 px-[max(28px,calc((100vw_-_1180px)/2))] py-0 max-[1080px]:h-auto max-[1080px]:flex-wrap max-[1080px]:py-3.5 max-[720px]:px-5">
          {content}
        </div>
      )}
    </header>
  );
}

export default TopNavbar;
