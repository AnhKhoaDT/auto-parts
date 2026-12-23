import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/features/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        sky: { 600: "#0369a1" },
        slate: { 500: "#526077" },
        brand: {
          dark: "#0b1320",
          navy: "#132238",
          accent: "#0284c7",
          amber: "#d97706",
        },
      },
    },
  },
  plugins: [],
};
export default config;

