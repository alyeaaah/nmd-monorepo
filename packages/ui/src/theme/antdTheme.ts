import type { ThemeConfig } from "antd";

/**
 * Single source of truth for Ant Design design tokens.
 *
 * Boundary rule: this file may ONLY contain visual/design tokens
 * (colors, radius, spacing, typography). It must never import
 * anything app-specific (routers, stores, API clients, env vars).
 *
 * Keep the `colorPrimary` etc. below in sync with each app's Tailwind
 * `brand` palette so Tailwind utilities and Ant Design components match.
 */
export const antdTheme: ThemeConfig = {
  token: {
    colorPrimary: "#b92b26",
    colorInfo: "#062f5d",
    colorSuccess: "#16a34a",
    colorWarning: "#d97706",
    colorError: "#dc2626",
    colorTextBase: "#222222",
    colorBgBase: "#ffffff",
    fontFamily: "var(--font-poppins), Poppins, sans-serif",
    fontSize: 16,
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
      itemSelectedBg: "#fff0f0",
      itemSelectedColor: "#b92b26"
    },
    Button: {
      borderRadius: 999,
      controlHeight: 48,
      controlHeightLG: 60,
      controlHeightSM: 36,
      fontWeight: 700,
      primaryShadow: "none"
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
