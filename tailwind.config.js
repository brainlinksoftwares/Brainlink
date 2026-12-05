/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  corePlugins: {
    preflight: false,
  },
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        outfit: ['Outfit', 'sans-serif'],
      },
    },
  },
  plugins: [require("daisyui")],
  daisyui: {
    // "brainlink-noir" — black + teal glass theme for the public website.
    // "brainlink"      — original light theme, still used by Studio (admin).
    // The public site's CSS variables (src/index.css) mirror these.
    themes: [
      {
        "brainlink-noir": {
          primary: "#2DD4BF",
          "primary-content": "#022C27",
          secondary: "#22D3EE",
          "secondary-content": "#062A33",
          accent: "#5EEAD4",
          "accent-content": "#022C27",
          neutral: "#0B1416",
          "neutral-content": "#E6F2F1",
          "base-100": "#05090A",
          "base-200": "#0A1214",
          "base-300": "#14262A",
          "base-content": "#E6F2F1",
          info: "#22D3EE",
          success: "#34D399",
          warning: "#FBBF24",
          error: "#F87171",
          "--rounded-box": "1.25rem",
          "--rounded-btn": "0.75rem",
          "--rounded-badge": "999px",
          "--animation-btn": "0.15s",
          "--btn-focus-scale": "0.98",
          "--border-btn": "1px",
        },
      },
      {
        brainlink: {
          primary: "#0F766E",
          "primary-content": "#FFFFFF",
          secondary: "#1E90FF",
          "secondary-content": "#FFFFFF",
          accent: "#14B8A6",
          "accent-content": "#042F2E",
          neutral: "#0F2A2E",
          "neutral-content": "#FFFFFF",
          "base-100": "#FFFFFF",
          "base-200": "#F3F9F8",
          "base-300": "#DCE9E7",
          "base-content": "#0F2A2E",
          info: "#0E7490",
          success: "#15803D",
          warning: "#B45309",
          error: "#DC2626",
          "--rounded-box": "0.875rem",
          "--rounded-btn": "0.5rem",
          "--rounded-badge": "999px",
          "--animation-btn": "0.15s",
          "--btn-focus-scale": "0.98",
          "--border-btn": "1px",
        },
      },
    ],
    darkTheme: false,
    // Studio has its own styling; don't let daisyUI paint the root element.
    base: false,
    logs: false,
  },
}
