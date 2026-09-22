import type { ThemeConfig } from "antd";

/**
 * Single source of truth for Ant Design design tokens.
 *
 * Boundary rule: this file may ONLY contain visual/design tokens
 * (colors, radius, spacing, typography). It must never import
 * anything app-specific (routers, stores, API clients, env vars).
 *
 * Keep the `colorPrimary` etc. below in sync with the `brand` palette
 * in packages/config-tailwind/tailwind.config.js so Tailwind utility
 * classes and Ant Design components render with the same brand colors.
 */
export const antdTheme: ThemeConfig = {
  token: {
    colorPrimary: "#1a5cff",
    colorInfo: "#1a5cff",
    colorSuccess: "#16a34a",
    colorWarning: "#d97706",
    colorError: "#dc2626",
    colorTextBase: "#0f172a",
    colorBgBase: "#ffffff",
    fontFamily:
      "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    borderRadius: 8,
    wireframe: false
  },
  components: {
    Layout: {
      headerBg: "#ffffff",
      headerHeight: 64,
      headerPadding: "0 24px",
      bodyBg: "#f5f7fa"
    },
    Menu: {
      itemSelectedBg: "#eef4ff",
      itemSelectedColor: "#1a5cff"
    },
    Button: {
      borderRadius: 8,
      controlHeight: 40
    }
  }
};

/** Dark-mode variant. Apps opt into this via antd's `algorithm` + ConfigProvider. */
export const antdDarkTheme: ThemeConfig = {
  ...antdTheme,
  token: {
    ...antdTheme.token,
    colorBgBase: "#0f172a",
    colorTextBase: "#f1f5f9"
  }
};

export default antdTheme;
