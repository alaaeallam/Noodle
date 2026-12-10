import type { Config } from "tailwindcss";

const config = {
  darkMode: ["class"],
  content: [
    "./pages/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./app/**/*.{ts,tsx}",
    "./src/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  // content: ["app/**/*.{ts,tsx}", "components/**/*.{ts,tsx}"],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },

    extend: {
      transitionProperty: {
        // Customize or disable transition properties
        none: "none",
      },
      // B Burgers palette (mirrors the mobile apps' tokens). The stock
      // template's sky/blue accent scales are remapped onto turquoise so links
      // and highlights follow the brand; green stays green for success.
      colors: {
        "primary-color": "#006B64",
        "secondary-color": "#F9F5E8",
        "secondary-border-color": "#1D1B19",
        brand: {
          turquoise: "#2B9E96",
          "deep-turquoise": "#006B64",
          "deep-turquoise-dark": "#005A54",
          papyrus: "#E7DCBD",
          cream: "#F9F5E8",
          kohl: "#1D1B19",
          carnelian: "#B5482E",
          ochre: "#E8A93A",
          "egyptian-blue": "#1E4FA0",
          malachite: "#1F6A4F",
          sandstone: "#D7B37D",
          gold: "#C29A45",
          border: "#D8D0BE",
          muted: "#6B655C",
        },
        sky: {
          50: "#EEF7F6",
          100: "#DDEEEA",
          200: "#B5DDD8",
          300: "#7FC4BE",
          400: "#45A9A1",
          500: "#2B9E96",
          600: "#006B64",
          700: "#005A54",
          800: "#004A45",
          900: "#003A36",
          950: "#002623",
        },
        blue: {
          50: "#EEF7F6",
          100: "#DDEEEA",
          200: "#B5DDD8",
          300: "#7FC4BE",
          400: "#45A9A1",
          500: "#2B9E96",
          600: "#006B64",
          700: "#005A54",
          800: "#004A45",
          900: "#003A36",
          950: "#002623",
        },
      },
      width: {
        "custom-button": "110px",
        "app-bar-search-width": "408px",
      },
      height: {
        "custom-button": "45px",
      },
      fontSize: {
        "heading-1": "20px",
        "heading-2": "36px",
        "card-h1": "16px",
        "card-h2": "",
        "btn-h": "",
      },
      // --font-body / --font-display switch order with `dir` (global.css).
      fontFamily: {
        sans: ["var(--font-body)"],
        // `font-inter` is used all over the stock markup - point it at the
        // brand body face instead of an unloaded Inter.
        inter: ["var(--font-body)"],
        display: ["var(--font-body)"],
      },
      scale: {
        102: '1.02',
      },
    },
  },
  plugins: [require("tailwind-scrollbar")],
} satisfies Config;

export default config;
