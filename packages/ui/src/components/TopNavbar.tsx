"use client";

import React, { useEffect, useState } from "react";
import { Dropdown, type MenuProps } from "antd";
import { CloseOutlined, DownOutlined, MenuOutlined, UserOutlined } from "@ant-design/icons";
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
  /** Called when the user clicks "HCP Access". */
  onSignIn?: () => void;
  /** Called when a logged-in user clicks "Profile" (navigates to the dashboard). */
  onPortalClick?: () => void;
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
  onSignIn,
  onPortalClick,
  extra,
  renderContentWrapper
}: TopNavbarProps) {
  const navItems = items ?? (publicUrl ? buildDefaultTopNavItems(publicUrl) : DEFAULT_TOP_NAV_ITEMS);
  const [mobileOpen, setMobileOpen] = useState(false);
  // Close the mobile menu after navigating (activeKey follows the route).
  useEffect(() => setMobileOpen(false), [activeKey]);

  const renderMobileLink = (item: TopNavbarItem, nested = false) => {
    const className = `block rounded-lg px-3 py-3 font-display text-[15px] font-semibold no-underline ${
      nested ? "pl-6 text-[14px] font-medium text-[#425466]" : "text-[#00264d]"
    }`;
    const label = <span className={className}>{item.label}</span>;
    return (
      <li key={item.key} onClick={() => setMobileOpen(false)}>
        {renderLink ? renderLink(item, label) : (
          <a className={className} href={item.url ?? item.href ?? item.key}>
            {item.label}
          </a>
        )}
      </li>
    );
  };
  const renderNavItem = (item: TopNavbarItem) => {
    const isActive = activeKey === item.key || activeKey === item.url || activeKey === item.href;
    const hasDropdown = Boolean(item.children?.length);
    const linkClass = `inline-flex items-center gap-1 whitespace-nowrap align-middle font-display !text-[13px] font-semibold leading-[18px] tracking-normal ${isActive ? "text-[#c8322b]" : ""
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

  const content = (
    <>
      <div className="inline-flex shrink-0 items-center [&_img]:h-auto [&_img]:w-[74px]">{logo}</div>
      <nav
        className="flex flex-1 items-center justify-center gap-7 text-[#00264d] [&_svg]:text-[9px] max-[1080px]:hidden"
        aria-label="Primary navigation"
      >
        {navItems.map(renderNavItem)}
      </nav>

      <div className="inline-flex shrink-0 items-center gap-2">
        <button
          type="button"
          className="hidden h-9 w-9 items-center justify-center rounded-full border border-[#d9e2ea] bg-white text-[#00264d] max-[1080px]:inline-flex"
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileOpen}
          aria-controls="mobile-primary-navigation"
          onClick={() => setMobileOpen((open) => !open)}
        >
          {mobileOpen ? <CloseOutlined /> : <MenuOutlined />}
        </button>
        {extra ?? (
          user ? (
            <>
              <button
                className="ds-btn ds-btn-sm ds-btn-primary !h-9 !px-5 !text-[12px]"
                type="button"
                onClick={onPortalClick}
              >
                HCP Portal
              </button>
              <button
                className="inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full border border-white bg-white px-4 font-sans text-[12px] font-bold tracking-normal text-[#b92b26] shadow-[0_8px_18px_rgba(15,23,42,0.04)] transition-colors hover:bg-[#fff7f7]"
                type="button"
                onClick={onPortalClick}
              >
                <UserOutlined className="text-[14px]" />
                <span>Profile</span>
              </button>
            </>
          ) : (
            <button
              className="ds-btn ds-btn-sm ds-btn-outline !h-9 !px-5 !text-[12px]"
              type="button"
              onClick={onSignIn}
            >
              HCP Access
            </button>
          )
        )}
      </div>
    </>
  );

  const mobileMenu = mobileOpen ? (
    <nav
      id="mobile-primary-navigation"
      aria-label="Primary navigation"
      className="hidden max-h-[calc(100vh-64px)] overflow-y-auto border-t border-[#17304d14] bg-white px-5 py-3 max-[1080px]:block"
    >
      <ul className="m-0 grid list-none gap-0.5 p-0">
        {navItems.map((item) =>
          item.children?.length ? (
            <li key={item.key}>
              <span className="block px-3 pb-1 pt-3 font-display text-[12px] font-semibold uppercase tracking-[0.6px] text-[#8ba0b6]">
                {item.label}
              </span>
              <ul className="m-0 list-none p-0">
                {item.children.map((child) => renderMobileLink(child, true))}
              </ul>
            </li>
          ) : (
            renderMobileLink(item)
          ),
        )}
      </ul>
    </nav>
  ) : null;

  return (
    <header className="sticky top-0 z-20 border-b border-[#17304d14] bg-[#f2f2f2]">
      {renderContentWrapper ? (
        renderContentWrapper(content)
      ) : (
        <div className="flex min-h-[64px] items-center justify-between gap-6 px-16 py-0 max-[1080px]:h-auto max-[1080px]:flex-wrap max-[1080px]:py-3.5 max-[720px]:px-5">
          {content}
        </div>
      )}
      {mobileMenu}
    </header>
  );
}

export default TopNavbar;
