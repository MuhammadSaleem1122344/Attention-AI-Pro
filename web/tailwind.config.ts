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
        studio: {
          bg: "#060913",
          panel: "#0d1425",
          card: "#111a2e",
          border: "rgba(148, 163, 184, 0.16)",
        },
      },
    },
  },
  plugins: [],
};

export default config;
