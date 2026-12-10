# E-Ship Lernkarten

Simples Karteikarten-System (Anki-Prinzip) für die E-Ship-Klausur am **16.12.2026**. 267 Karten aus `E-Ship_All_Weeks.apkg`, mit Lernplan, Wischen am Handy und Tastatur am Laptop.

- **Lernen:** Karte antippen → Antwort → in eine der vier Ecken ziehen: ↖ Nochmal, ↙ Schwer, ↘ Gut, ↗ Einfach (links = nicht gewusst, rechts = gewusst; oben = Extrem, unten = knapp). Die Ecken zeigen den nächsten Termin und sind auch antippbar. Laptop: Leertaste, `1`–`4`, Pfeiltasten.
- **Prüfungsfragen:** 536 Multiple-Choice-Fragen (146 echte Klausurfragen, 390 Übungsfragen). Modus *Zufällig* (aus allen Wochen) oder *Nach Thema* (Wochen 1–7, Gäste); Fragenart *Übung*, *Echte Klausur* oder *Beides*; Umfang 10/20/40/alle; Fokus *Ungelöste* (nie richtig / zuletzt falsch). Direktes Feedback mit Erklärung und Quelle, am Ende „Falsche nochmal“. Daten: `src/lib/questions.json` (Export mit `tools/export_questions.py`).
- **Tipp-Modus:** Schalter „Antworten eintippen“ auf der Startseite. Darunter der Schalter „KI bewertet für mich“ (Standard an; ist er aus, prüft die KI nur und gibt Feedback samt Trefferquote, die Ecke wählst du selbst). Du schreibst die Antwort, `/api/grade` lässt OpenAI sie gegen die Musterlösung prüfen (richtig / teilweise / falsch plus Feedback) liefert dazu eine Trefferquote (0–100 %) und wählt (bei „KI bewertet für mich“) die Ecke automatisch: falsch → Nochmal, teilweise → Schwer, richtig → Gut, sehr vollständig (≥ 95 %) → Einfach. Die Karte rutscht in die Ecke und wird nach 4,5 s übernommen, bis dahin kannst du sie umziehen oder „Ändern“ drücken. Braucht die Umgebungsvariable `OPENAI_API_KEY` (nur Server); nur eingeloggte Nutzer können die Route nutzen.
- **Algorithmus:** SM-2 mit Lernschritten (1 / 10 Min). Intervalle sind auf die Zeit bis zur Klausur gedeckelt, jede Karte kommt vor dem 16.12. noch einmal.
- **Lernplan:** `src/lib/plan.ts`. Neue Karten gleichmäßig 7.–13.12., danach Klausur-Fokus, Generalprobe. Rückstand wird auf die restlichen Tage verteilt.
- **Bestenliste:** Widget auf der Startseite (beide Designs) mit Rangliste *Heute* / *Gesamt* (Antworten), Serie, Karten gesehen und Live-Aktivität („lernt gerade Karten“ / „löst gerade Prüfungsfragen“, wenn die letzte Antwort unter 5 Min. her ist; Abruf alle 30 s). Sichtbar sind nur Nutzername und Zähler, nie Antworten. Jeder kann sich per Schalter ausblenden. Daten kommen aus der Funktion `flash_leaderboard()` und der Tabelle `flash_profile` (Migration `supabase/migrations/0006_flash_leaderboard.sql`, muss im Supabase-Projekt eingespielt werden).
- **Gesamtfortschritt:** Widget auf der Startseite (beide Designs): Ring mit Gesamt-Prozent (je zur Hälfte sicher gewusste Karten und zuletzt richtig beantwortete Prüfungsfragen), Balken für Karten (sicher / im Lernen / neu) und Prüfungsfragen (richtig / falsch / offen), Stand gegenüber dem Lernplan sowie Antworten und Lerntage insgesamt. Rechnung in `src/lib/progress.ts`; gelöschte Karten zählen nicht mit.
- **Diagramme im Fortschritt:** Unter dem Gesamtfortschritt wechselt ein Umschalter zwischen vier Ansichten (Module in `src/components/ProgressCharts.tsx`, Zeichnung in `src/components/charts/`, Optik je Design in `charts/skin.ts`): *Tage* (Balken je Lerntag bis zur Klausur, richtig/falsch, darunter neue Karten geschafft/laut Plan), *Sets* (Punkt-Diagramm, jede Karte ein Punkt, je Stapel; Balken rechts = Klausurfragen der Woche), *Themen* (die 21 Klausurthemen mit Priorität und bisherigen Klausur-/Übungsfragen aus `src/lib/topics.ts`, wahlweise nach Relevanz oder größter Lücke) und *Fragen* (jede der 536 Prüfungsfragen ein Punkt). Punkte mit Ring sind klausur-relevant. „Nicht vergessen“ zeigt Sets ohne Versuch und wichtige, noch wackelige Themen; Antippen (auch einer Zeile) startet eine Extra-Runde. Datenaufbereitung: `src/lib/charts.ts`.
- **Speicher:** sofort im Gerät (localStorage, funktioniert offline), zusätzlich in Supabase (Tabellen `flash_card_states`, `flash_daily`, Migration `supabase/migrations/0004_flash_cards.sql`). Login = Account von München Guessr / Gym-App.

```bash
npm install && npm run dev   # http://localhost:3000
npm test                     # Algorithmus + Plan
```

Karten stehen in `src/lib/cards.json` (aus der .apkg exportiert).

## Registrierung
Neue Accounts legt `/api/signup` über den Supabase-Admin-Zugang an (die normale Supabase-Registrierung lehnt die Fake-Mailadressen `username@users.muenchen-guessr.app` als ungültig ab). Dafür muss in Vercel die Umgebungsvariable `SUPABASE_SERVICE_ROLE_KEY` gesetzt sein (nur Server, niemals `NEXT_PUBLIC_`).
