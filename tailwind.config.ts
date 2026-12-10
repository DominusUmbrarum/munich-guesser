import type { Config } from "tailwindcss";

// Designsprache „Aura": schwarzer Grund, weiches Licht als Material, leichte Schrift.
const config: Config = {
  content: { relative: true, files: ["./src/**/*.{ts,tsx}"] },
  theme: {
    extend: {
      colors: {
        void: { DEFAULT: "#0B0B0D", 2: "#141417", 3: "#1C1C20" },
        ink: "#F3F0EA",
        rose: "#F0357F",
        ember: "#FF6B2C",
        sage: "#9CC6AA",
        cobalt: "#3B5BFF",
        lilac: "#D3A9DE",
        marker: "#E9E64A",
      },
      fontFamily: {
        sans: ['"Hanken Grotesk Variable"', "system-ui", "sans-serif"],
      },
      borderRadius: { squircle: "2.25rem" },
    },
  },
  plugins: [],
};
export default config;
