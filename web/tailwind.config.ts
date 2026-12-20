import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // "Midnight aurora": deep indigo neutrals instead of flat black.
        ink: {
          950: "#070a22",
          900: "#0e1337",
          850: "#131944",
          800: "#1a2152",
          700: "#283069",
          600: "#3a4383",
          500: "#6f76a6",
          400: "#9ba1cc",
          300: "#c4c8ea",
          200: "#dfe2f7",
          100: "#eef0ff",
          50: "#f8f9ff",
        },
        accent: {
          DEFAULT: "#8b7bff",
          soft: "rgba(139, 123, 255, 0.14)",
          cyan: "#22d3ee",
          pink: "#f472b6",
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      boxShadow: {
        glow: "0 10px 30px -10px rgba(124, 92, 255, 0.55)",
        card: "0 1px 0 0 rgba(255,255,255,0.06) inset, 0 20px 40px -24px rgba(0,0,0,0.6)",
      },
      keyframes: {
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(14px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "fade-in": { "0%": { opacity: "0" }, "100%": { opacity: "1" } },
        drift: {
          "0%, 100%": { transform: "translate3d(0,0,0) scale(1)" },
          "50%": { transform: "translate3d(40px,30px,0) scale(1.12)" },
        },
        "drift-rev": {
          "0%, 100%": { transform: "translate3d(0,0,0) scale(1.05)" },
          "50%": { transform: "translate3d(-50px,40px,0) scale(0.95)" },
        },
        shimmer: { "0%": { backgroundPosition: "-200% 0" }, "100%": { backgroundPosition: "200% 0" } },
        scan: {
          "0%": { top: "-10%" },
          "100%": { top: "100%" },
        },
        "pulse-ring": {
          "0%": { transform: "scale(1)", opacity: "0.7" },
          "100%": { transform: "scale(2.6)", opacity: "0" },
        },
      },
      animation: {
        "fade-up": "fade-up 0.55s cubic-bezier(0.22, 1, 0.36, 1) both",
        "fade-in": "fade-in 0.4s ease-out both",
        drift: "drift 18s ease-in-out infinite",
        "drift-rev": "drift-rev 22s ease-in-out infinite",
        shimmer: "shimmer 2.2s linear infinite",
        scan: "scan 1.8s ease-in-out infinite alternate",
        "pulse-ring": "pulse-ring 1.6s ease-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
