/**
 * Base Tailwind preset shared by all apps (public-site & internal-dashboard).
 * Apps consume this via `presets: [require("@repo/config-tailwind")]`
 * so design tokens (colors, spacing, fonts) stay in one place and stay
 * visually in sync with the Ant Design theme tokens in @repo/ui.
 *
 * IMPORTANT: keep these values aligned with packages/ui/src/theme/antdTheme.ts
 */
/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  content: [],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#eef4ff",
          100: "#d9e6ff",
          200: "#b3ccff",
          300: "#80abff",
          400: "#4d84ff",
          500: "#1a5cff",
          600: "#0d47d9",
          700: "#0937ab",
          800: "#082c85",
          900: "#06215f"
        },
        surface: {
          DEFAULT: "#ffffff",
          subtle: "#f5f7fa",
          dark: "#0f172a"
        }
      },
      fontFamily: {
        sans: [
          "Inter",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "Roboto",
          "sans-serif"
        ]
      },
      borderRadius: {
        DEFAULT: "8px",
        lg: "12px"
      }
    }
  },
  plugins: [],
  // Tailwind preflight is disabled at app-level config where Ant Design's
  // own CSS reset is used instead, to avoid the two resets fighting.
  corePlugins: {
    preflight: true
  }
};
