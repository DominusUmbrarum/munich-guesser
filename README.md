# E-Ship Lernkarten

Simples Karteikarten-System (Anki-Prinzip) für die E-Ship-Klausur am **16.12.2026**. 267 Karten aus `E-Ship_All_Weeks.apkg`, mit Lernplan, Wischen am Handy und Tastatur am Laptop.

- **Lernen:** Karte antippen → Antwort → nach rechts wischen = gewusst, nach links = nochmal. Unten die vier Anki-Buttons (Nochmal / Schwer / Gut / Einfach) mit Vorschau des nächsten Termins. Laptop: Leertaste, `1`–`4`, ← →.
- **Algorithmus:** SM-2 mit Lernschritten (1 / 10 Min). Intervalle sind auf die Zeit bis zur Klausur gedeckelt, jede Karte kommt vor dem 16.12. noch einmal.
- **Lernplan:** `src/lib/plan.ts`. Neue Karten gleichmäßig 7.–13.12., danach Klausur-Fokus, Generalprobe. Rückstand wird auf die restlichen Tage verteilt.
- **Speicher:** sofort im Gerät (localStorage, funktioniert offline), zusätzlich in Supabase (Tabellen `flash_card_states`, `flash_daily`, Migration `supabase/migrations/0004_flash_cards.sql`). Login = Account von München Guessr / Gym-App.

```bash
npm install && npm run dev   # http://localhost:3000
npm test                     # Algorithmus + Plan
```

Karten stehen in `src/lib/cards.json` (aus der .apkg exportiert).
