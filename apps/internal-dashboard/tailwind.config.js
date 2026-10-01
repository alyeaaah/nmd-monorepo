/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
    "../../packages/ui/src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#FAF5F4",
          100: "#F6EAE9",
          200: "#EBCCCB",
          300: "#DE9E9B",
          400: "#D26460",
          500: "#A52823",
          600: "#891F1B",
          700: "#6D1815",
          800: "#55120F",
          900: "#410D0B",
          950: "#2B0807",
        },
        navy: {
          50: "#F3F7FC",
          100: "#E6EFF9",
          200: "#C3DAF3",
          300: "#8DBAED",
          400: "#4894EA",
          500: "#002855",
          600: "#002146",
          700: "#001A37",
          800: "#00142B",
          900: "#000F20",
          950: "#000A15",
        },
        gray: {
          whiteText: "#F7F7F7",
          captionGray: "#777777",
          secondaryText: "#666666",
          bodyText: "#333333",
          darkCharcoal: "#222222",
        },
        surface: {
          DEFAULT: "#ffffff",
          subtle: "#f5f7fa",
          dark: "#0f172a",
        },
      },
      fontFamily: {
        sans: ["var(--font-poppins)", "Poppins", "sans-serif"],
        display: ["var(--font-raleway)", "Raleway", "sans-serif"],
      },
      fontSize: {
        "heading-1": ["64px", { lineHeight: "76px", fontWeight: "800" }],
        "heading-2": ["48px", { lineHeight: "58px", fontWeight: "800" }],
        "heading-3": ["36px", { lineHeight: "44px", fontWeight: "800" }],
        "heading-4": ["28px", { lineHeight: "36px", fontWeight: "800" }],
        "heading-5": ["24px", { lineHeight: "32px", fontWeight: "800" }],
        "heading-6": ["20px", { lineHeight: "28px", fontWeight: "800" }],
        "body-lg": ["18px", { lineHeight: "28px", fontWeight: "400" }],
        "body-md": ["16px", { lineHeight: "24px", fontWeight: "400" }],
        "body-sm": ["14px", { lineHeight: "20px", fontWeight: "400" }],
        "body-xs": ["12px", { lineHeight: "18px", fontWeight: "400" }],
        caption: ["12px", { lineHeight: "16px", fontWeight: "400" }],
        overline: ["10px", { lineHeight: "16px", fontWeight: "700" }],
      },
      borderRadius: {
        DEFAULT: "8px",
        lg: "12px",
      },
    },
  },
  plugins: [],
  corePlugins: {
    preflight: true,
  },
};
