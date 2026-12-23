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
        // Light "porcelain" theme. The scale is inverted (50 = darkest text, 950 = page)
        // so every component keeps the same class names.
        ink: {
          950: "#f4f6fb",
          900: "#ffffff",
          850: "#f1f3f9",
          800: "#e9ecf4",
          700: "#dde1ec",
          600: "#b6bdd0",
          500: "#8a93aa",
          400: "#5f6883",
          300: "#465069",
          200: "#30374f",
          100: "#1e2440",
          50: "#0f1430",
        },
        accent: {
          DEFAULT: "#5b4bf5",
          soft: "rgba(91, 75, 245, 0.10)",
          cyan: "#0e8fb5",
          pink: "#db2777",
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      boxShadow: {
        glow: "0 8px 20px -8px rgba(91, 75, 245, 0.45)",
        card: "0 1px 2px rgba(16, 24, 64, 0.04), 0 4px 16px -6px rgba(16, 24, 64, 0.08)",
        lift: "0 2px 4px rgba(16, 24, 64, 0.05), 0 18px 36px -14px rgba(16, 24, 64, 0.18)",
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
