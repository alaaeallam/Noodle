/* eslint-disable no-undef */
/* eslint-disable @typescript-eslint/no-require-imports */
/** @type {import('tailwindcss').Config} */

module.exports = {
  // NOTE: Update this to include the paths to all of your component files.
  content: ["./app/**/*.{js,jsx,ts,tsx}", "./lib/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      // B Burgers tokens — mirror lib/utils/constants/tokens.ts.
      // className fonts are static (Latin); use font() from
      // lib/utils/constants/typography in style props where Arabic matters.
      fontFamily: {
        hero: ["Montserrat800"],
        title: ["Montserrat700"],
        button: ["Montserrat600"],
        body: ["Montserrat400"],
        label: ["Montserrat500"],
      },
      colors: {
        primary: "#006B64",
        turquoise: "#2B9E96",
        papyrus: "#E7DCBD",
        cream: "#F9F5E8",
        kohl: "#1D1B19",
        carnelian: "#B5482E",
        ochre: "#E8A93A",
        "egyptian-blue": "#1E4FA0",
        malachite: "#1F6A4F",
        border: "#D8D0BE",
        muted: "#6B655C",
      },
      borderRadius: {
        sm: "6px",
        md: "10px",
        lg: "16px",
      },
    },
  },
  plugins: [],
};
