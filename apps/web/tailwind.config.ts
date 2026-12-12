import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        paper: "#F6F2E9",
        ink: "#1C232B",
        muted: "#5F6B76",
        line: "#D8D1C4",
        accent: "#0F766E",
        accentSoft: "#DCEDEA",
        warn: "#B45309",
        danger: "#B91C1C",
        ok: "#166534",
      },
      fontFamily: {
        serif: ["var(--font-serif)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "Arial", "sans-serif"],
        mono: ["var(--font-mono)", "Consolas", "monospace"],
      },
      boxShadow: {
        panel: "0 1px 2px rgba(28,35,43,0.06), 0 8px 24px rgba(28,35,43,0.04)",
      },
    },
  },
  plugins: [],
};
export default config;
