import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  // Class-based dark mode so we can control it per-page (dashboard = dark,
  // landing/auth = light) without fighting CSS media queries.
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        // Design system — single source of truth
        bg: {
          dark: "#0A0A0F",
          light: "#F7F6F3",
        },
        accent: "#6E3BFF",
        success: "#22C55E",
        warning: "#F59E0B",
        critical: "#EF4444",
        text: {
          "primary-dark": "#F0EFF4",
          "secondary-dark": "#6B6B7B",
          "primary-light": "#0A0A0F",
          "secondary-light": "#6B6B7B",
        },
        border: {
          dark: "#1C1C27",
          light: "#E4E3DF",
        },
        // Badge colors by category type
        badge: {
          state: "#6E3BFF",      // violet — state/timing
          network: "#3B82F6",    // blue
          auth: "#F59E0B",       // warning yellow
          server: "#EF4444",     // red
          silent: "#6B6B7B",     // grey
        },
      },
      fontFamily: {
        // Loaded via next/font in layout.tsx — Tailwind just needs the var names
        sans: ["var(--font-geist-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-geist-mono)", "monospace"],
      },
      borderRadius: {
        // Design rule: 8px max
        DEFAULT: "8px",
        lg: "8px",
        xl: "8px",
        "2xl": "8px",
      },
      transitionDuration: {
        // Design rule: 150ms for all animations
        DEFAULT: "150ms",
      },
    },
  },
  plugins: [],
};

export default config;
