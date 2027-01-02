/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
    "../../packages/ui/src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        reader: {
          background: "var(--reader-background)",
          surface: "var(--reader-surface)",
          text: "var(--reader-text)",
          muted: "var(--reader-muted)",
          border: "var(--reader-border)",
          accent: "var(--reader-accent)",
          "accent-wash": "var(--reader-accent-wash)",
          secondary: "var(--reader-secondary)",
          "secondary-wash": "var(--reader-secondary-wash)",
          "on-secondary": "var(--reader-on-secondary)",
          focus: "var(--reader-focus)",
          footer: "var(--reader-footer)",
        },
        brand: {
          50: "#FFF5EF",
          100: "#FDE7DC",
          200: "#F9CDBB",
          300: "#F3A78D",
          400: "#E35436",
          500: "#B83B24",
          600: "#96301C",
          700: "#782818",
          800: "#5D2014",
          900: "#45190F",
          950: "#2C110B",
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
        sans: ["var(--font-inter)", "Inter", "sans-serif"],
        display: ["var(--font-raleway)", "Raleway", "sans-serif"],
        manrope: ["var(--font-manrope)", "Manrope", "sans-serif"],
        inter: ["var(--font-inter)", "Inter", "sans-serif"],
      },
      fontSize: {
        display: ["48px", { lineHeight: "58px", fontWeight: "800" }],
        "heading-1": ["36px", { lineHeight: "44px", fontWeight: "800" }],
        "heading-2": ["28px", { lineHeight: "36px", fontWeight: "700" }],
        "heading-3": ["24px", { lineHeight: "32px", fontWeight: "700" }],
        "heading-4": ["20px", { lineHeight: "28px", fontWeight: "700" }],
        "heading-5": ["18px", { lineHeight: "22px", fontWeight: "700" }],
        "heading-6": ["16px", { lineHeight: "24px", fontWeight: "600" }],
        "heading-7": ["14px", { lineHeight: "20px", fontWeight: "600" }],
        "body-lg": ["18px", { lineHeight: "28px", fontWeight: "400" }],
        "body-md": ["16px", { lineHeight: "24px", fontWeight: "400" }],
        "body-sm": ["14px", { lineHeight: "20px", fontWeight: "400" }],
        "body-xs": ["12px", { lineHeight: "18px", fontWeight: "400" }],
        caption: ["12px", { lineHeight: "16px", fontWeight: "400" }],
        overline: ["10px", { lineHeight: "16px", fontWeight: "700" }],
      },
      keyframes: {
        "fade-slide-up": {
          from: { opacity: "0", transform: "translate3d(0, 24px, 0)" },
          to: { opacity: "1", transform: "translate3d(0, 0, 0)" },
        },
        "fade-slide-left": {
          from: { opacity: "0", transform: "translate3d(32px, 0, 0)" },
          to: { opacity: "1", transform: "translate3d(0, 0, 0)" },
        },
        "fade-slide-right": {
          from: { opacity: "0", transform: "translate3d(-32px, 0, 0)" },
          to: { opacity: "1", transform: "translate3d(0, 0, 0)" },
        },
        "timeline-progress": {
          from: { transform: "scaleX(0)" },
          to: { transform: "scaleX(1)" },
        },
        "timeline-step-color": {
          from: { filter: "grayscale(1) opacity(0.5)" },
          to: { filter: "grayscale(0) opacity(1)" },
        },
        float: {
          "0%, 100%": { transform: "translate3d(0, -12px, 0)" },
          "50%": { transform: "translate3d(0, 12px, 0)" },
        },
      },
      animation: {
        "fade-slide-up":
          "fade-slide-up 640ms cubic-bezier(0.22, 1, 0.36, 1) both",
        "fade-slide-left":
          "fade-slide-left 640ms cubic-bezier(0.22, 1, 0.36, 1) both",
        "fade-slide-right":
          "fade-slide-right 640ms cubic-bezier(0.22, 1, 0.36, 1) both",
        "timeline-progress": "timeline-progress 6s linear both",
        "timeline-step-color": "timeline-step-color 600ms ease both",
        float: "float 4s ease-in-out infinite",
      },
      borderRadius: {
        DEFAULT: "8px",
        lg: "12px",
        xl: "16px",
      },
    },
  },
  plugins: [],
  corePlugins: {
    preflight: true,
  },
  safelist: [
    "text-heading-3",
    "text-heading-4",
    "text-heading-5",
    "text-heading-6",
    "text-heading-7",
  ],
};
