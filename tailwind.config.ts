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
        parchment: {
          DEFAULT: "var(--color-parchment)",
          dark: "var(--color-parchment-dark)",
        },
        leather: {
          DEFAULT: "var(--color-leather)",
          dark: "var(--color-leather-dark)",
          light: "var(--color-leather-light)",
        },
        ink: "var(--color-ink)",
        rust: "var(--color-rust)",
      },
      fontFamily: {
        rye: ["var(--font-rye)", "serif"],
        typewriter: ["var(--font-special-elite)", "monospace"],
        sans: ["var(--font-inter)", "sans-serif"],
      },
      boxShadow: {
        western: "3px 3px 0px 0px rgba(0,0,0,0.2)",
        embossed: "inset 2px 2px 5px rgba(0,0,0,0.5), inset -2px -2px 5px rgba(255,255,255,0.1)",
      }
    },
  },
  plugins: [],
};
export default config;
