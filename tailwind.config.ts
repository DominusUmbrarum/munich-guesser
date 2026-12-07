import type { Config } from "tailwindcss";

const config: Config = {
  content: { relative: true, files: ["./src/**/*.{ts,tsx}"] },
  theme: {
    extend: {
      colors: {
        night: { DEFAULT: "#071A3D", 2: "#0C2757", 3: "#13377A" },
        isar: { DEFAULT: "#1E6BFF", light: "#7CC4FF", pale: "#DCEEFF" },
        brezn: { DEFAULT: "#FFC531", dark: "#E9A400" },
        hit: "#FF4D6D",
        wiesn: "#2ED8A3",
      },
      fontFamily: {
        display: ['"Baloo 2 Variable"', "system-ui", "sans-serif"],
        sans: ['"Nunito Variable"', "system-ui", "sans-serif"],
      },
      boxShadow: {
        pop: "0 6px 0 0 rgba(0,0,0,0.25)",
        glow: "0 0 40px rgba(124,196,255,0.35)",
      },
    },
  },
  plugins: [],
};
export default config;
