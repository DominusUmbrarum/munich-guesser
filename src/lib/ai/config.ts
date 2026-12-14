// EINZIGE Stelle für OpenAI-Modelle und Kostengrenzen. Keine Modellnamen anderswo im Code.
// Reines Modul (keine Browser- oder Node-APIs): genutzt von API-Routen, Frontend und den Skripten.

/** Alles, was beim Klicken in der App läuft: Erklärungen, Begriffe, Antwortprüfung. */
export const MODEL_RUNTIME = "gpt-5.4-nano";
/** Nur für den Knopf „Genauer erklären“ (bewusster Klick). */
export const MODEL_DETAIL = "gpt-5.4-mini";
/** Nur für die einmaligen Skripte (Spickzettel, Glossar). Laufen nur manuell per Befehl, nie aus der App. */
export const MODEL_SETUP = "gpt-5.4";
/** Embedding-Modell für die einmalige Wochen-Zuordnung (ein Chat-Modell kann keine Embeddings). */
export const MODEL_EMBED = "text-embedding-3-small";

/**
 * Niedrigster Reasoning-Wert für die App-Aufrufe. Laut OpenAI-Modellseite unterstützen gpt-5.4-nano
 * und gpt-5.4-mini "none" (none, low, medium, high, xhigh), "minimal" gibt es dort nicht.
 */
export const REASONING_RUNTIME = "none";

/** max_output_tokens pro Aufrufart. */
export const MAX_TOKENS = {
  why: 200, // „Warum ist das richtig?“ (Prüfungsfrage)
  card: 200, // „Erklär mir das“ (Karteikarte)
  term: 120, // Begriff
  grade: 160, // Antwortprüfung im Tipp-Modus
  detail: 400, // „Genauer erklären“
} as const;

/** Höchstens so viele OpenAI-Aufrufe der App pro Tag (alle Nutzer zusammen, Tag nach deutscher Zeit). Cache-Treffer zählen nicht. */
export const DAILY_LIMIT = 300;
/** Höchstens so viele OpenAI-Aufrufe pro Nutzer und Tag, damit niemand das Gesamtlimit allein aufbraucht. */
export const DAILY_USER_LIMIT = 100;
/** Ab so vielen Input-Tokens in einem App-Aufruf wird laut gewarnt (dann geht zu viel Material mit). */
export const INPUT_TOKEN_WARN = 5000;

export const DAILY_LIMIT_MESSAGE = "Das Tageslimit für KI-Aufrufe ist erreicht. Bereits erklärte Karten gehen weiter, neue ab morgen.";
