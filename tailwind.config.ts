import type { Config } from "tailwindcss";

const v = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

// Zwei Designs im selben Projekt:
//  · „Aura" (neu): Farben kommen aus CSS-Variablen, damit Dunkel und Hell dieselben Klassen nutzen.
//  · „Klassisch": die alte Palette (night, isar, brezn …), nur in src/components/classic im Einsatz.
const config: Config = {
  content: { relative: true, files: ["./src/**/*.{ts,tsx}"] },
  theme: {
    extend: {
      colors: {
        // Aura – wechseln mit dem Modus
        void: { DEFAULT: v("void"), 2: v("void2"), 3: v("void3") },
        ink: v("ink"),
        fg: v("fg"), // Überlagerung: weiß im Dunkeln, fast schwarz im Hellen
        shade: v("shade"), // Abdunkeln auf Farbkacheln: schwarz im Dunkeln, weiß im Hellen
        marker: v("marker"),
        "marker-ink": v("marker-ink"),
        "rose-ink": v("rose-ink"),
        "sage-ink": v("sage-ink"),
        // Aura – feste Farben
        rose: "#F0357F",
        ember: "#FF6B2C",
        sage: "#9CC6AA",
        cobalt: "#3B5BFF",
        lilac: "#D3A9DE",
        // Klassisch
        night: { DEFAULT: "#071A3D", 2: "#0C2757", 3: "#13377A" },
        isar: { DEFAULT: "#1E6BFF", light: "#7CC4FF", pale: "#DCEEFF" },
        brezn: { DEFAULT: "#FFC531", dark: "#E9A400" },
        hit: "#FF4D6D",
        wiesn: "#2ED8A3",
      },
      fontFamily: {
        sans: ['"Hanken Grotesk Variable"', "system-ui", "sans-serif"],
        display: ['"Baloo 2 Variable"', "system-ui", "sans-serif"],
      },
      borderRadius: { squircle: "1.75rem", panel: "1.75rem" },
      boxShadow: {
        pop: "0 6px 0 0 rgba(0,0,0,0.25)",
        glow: "0 0 40px rgba(124,196,255,0.35)",
      },
    },
  },
  plugins: [],
};
export default config;
