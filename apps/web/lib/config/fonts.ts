import localFont from "next/font/local";

// B Burgers brand type (same files as the mobile apps): Montserrat for Latin
// scripts, Cairo for Arabic. global.css picks the order per `dir`, so Arabic
// pages lead with Cairo and Latin glyphs inside them still get Montserrat.
export const montserrat = localFont({
  src: [
    { path: "../assets/fonts/Montserrat_400Regular.ttf", weight: "400" },
    { path: "../assets/fonts/Montserrat_500Medium.ttf", weight: "500" },
    { path: "../assets/fonts/Montserrat_600SemiBold.ttf", weight: "600" },
    { path: "../assets/fonts/Montserrat_700Bold.ttf", weight: "700" },
    { path: "../assets/fonts/Montserrat_800ExtraBold.ttf", weight: "800" },
  ],
  variable: "--font-montserrat",
  display: "swap",
});

export const cairo = localFont({
  src: [
    { path: "../assets/fonts/Cairo_400Regular.ttf", weight: "400" },
    { path: "../assets/fonts/Cairo_500Medium.ttf", weight: "500" },
    { path: "../assets/fonts/Cairo_700Bold.ttf", weight: "700" },
    { path: "../assets/fonts/Cairo_900Black.ttf", weight: "900" },
  ],
  variable: "--font-cairo",
  display: "swap",
});
