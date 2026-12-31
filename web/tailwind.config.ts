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
      // Flat, square, light-weight look shared by web and admin.
      borderRadius: { sm: "2px", DEFAULT: "2px", md: "2px", lg: "3px", xl: "3px", "2xl": "4px" },
      fontWeight: { semibold: "500", bold: "500", black: "600" },
      boxShadow: { sm: "0 1px 1px 0 rgb(0 0 0 / 0.05)" },
      maxWidth: { page: "1240px" },
      colors: {
        canvas: "#f5f5f5",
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

