/**
 * Erzwungenes Neuladen auf allen Geräten: Wert ändern und deployen. Geräte mit einem anderen Wert laden sofort hart neu,
 * auch mitten in einer Lernrunde (Karten sind einzeln gespeichert, die Probeklausur liegt im Gerätespeicher).
 * Für normale Updates NICHT ändern: dann laden Geräte erst neu, wenn gerade nichts offen ist.
 */
export const FORCE_RELOAD = "2026-12-14-nur-aura";
