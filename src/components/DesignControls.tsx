"use client";
import { useDesign } from "@/lib/design";
import { Icon, LensButton, Seg } from "./ui";

/** Design und Modus wählen (Einstellungen im neuen Design). */
export function DesignControls() {
  const { design, pref, setDesign, setThemePref } = useDesign();
  return (
    <div className="space-y-4">
      <div>
        <div className="mb-1.5 pl-1 text-sm text-ink/60">Design</div>
        <Seg
          label="Design"
          value={design}
          onChange={setDesign}
          options={[
            { v: "aura", label: "Neu", hint: "Aura" },
            { v: "classic", label: "Klassisch", hint: "das bisherige" },
          ]}
        />
      </div>
      <div>
        <div className="mb-1.5 pl-1 text-sm text-ink/60">Modus</div>
        <Seg
          label="Modus"
          value={pref}
          onChange={setThemePref}
          options={[
            { v: "dark", label: "Dunkel" },
            { v: "light", label: "Hell" },
            { v: "auto", label: "Automatisch" },
          ]}
        />
      </div>
    </div>
  );
}

/** Schnellwechsel Hell/Dunkel in der Kopfzeile. */
export function ThemeButton() {
  const { dark, toggleTheme } = useDesign();
  return (
    <LensButton onClick={toggleTheme} aria-label={dark ? "Helles Design einschalten" : "Dunkles Design einschalten"} title={dark ? "Hell" : "Dunkel"} className="!w-10 !px-0">
      <Icon name={dark ? "sun" : "moon"} size={17} />
    </LensButton>
  );
}
