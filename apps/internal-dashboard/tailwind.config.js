/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
    "../../packages/ui/src/**/*.{js,ts,jsx,tsx}"
  ],
  darkMode: "class",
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
  corePlugins: {
    preflight: true
  }
};
