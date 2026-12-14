"use client";
import type { ReactNode } from "react";
import { AUTH_BUTTON, AUTH_TITLE, type useAuthForm } from "@/lib/useAuthForm";
import { EMAIL_MAX, PASSWORD_MAX, PASSWORD_RULE, USERNAME_MAX } from "@/lib/validate";

type Form = ReturnType<typeof useAuthForm>;
type Skin = { input: string; title: string; error: string; info: string; link: string; note: string; google: string };

/** Felder und Links des Login-Formulars; das Aussehen kommt vom jeweiligen Design. */
export function AuthFields({ f, skin, button }: { f: Form; skin: Skin; button: (label: string, disabled: boolean) => ReactNode }) {
  const { mode } = f;
  const common = { className: skin.input, autoCapitalize: "none", autoCorrect: "off", spellCheck: false } as const;
  const title = AUTH_TITLE[mode];
  return (
    <>
      {title && <p className={skin.title}>{title}</p>}
      {(mode === "login" || mode === "forgot") && (
        <input {...common} placeholder="E-Mail oder Nutzername" aria-label="E-Mail oder Nutzername" autoComplete="username" maxLength={EMAIL_MAX} value={f.id} onChange={(e) => f.setId(e.target.value)} />
      )}
      {mode === "signup" && (
        <>
          <input {...common} type="email" inputMode="email" placeholder="E-Mail-Adresse" aria-label="E-Mail-Adresse" autoComplete="email" maxLength={EMAIL_MAX} value={f.email} onChange={(e) => f.setEmail(e.target.value)} />
          <input {...common} placeholder="Nutzername (3–20 Zeichen)" aria-label="Nutzername" autoComplete="username" maxLength={USERNAME_MAX} value={f.username} onChange={(e) => f.setUsername(e.target.value)} />
        </>
      )}
      {mode !== "forgot" && (
        <input
          className={skin.input}
          type="password"
          placeholder={mode === "login" ? "Passwort" : "Neues Passwort"}
          aria-label="Passwort"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          maxLength={PASSWORD_MAX}
          value={f.password}
          onChange={(e) => f.setPassword(e.target.value)}
        />
      )}
      {(mode === "signup" || mode === "recovery") && (
        <input className={skin.input} type="password" placeholder="Passwort wiederholen" aria-label="Passwort wiederholen" autoComplete="new-password" maxLength={PASSWORD_MAX} value={f.password2} onChange={(e) => f.setPassword2(e.target.value)} />
      )}
      {(mode === "signup" || mode === "recovery") && <p className={skin.note}>Passwort: {PASSWORD_RULE}.</p>}
      {f.error && (
        <p role="alert" className={skin.error}>
          {f.error}
        </p>
      )}
      {f.info && (
        <p role="status" className={skin.info}>
          {f.info}
        </p>
      )}
      {button(f.busy ? "Moment…" : AUTH_BUTTON[mode], f.busy)}
      {(mode === "login" || mode === "signup") && (
        <>
          <div className="flex items-center gap-3 px-1 text-xs opacity-60" aria-hidden>
            <span className="h-px flex-1 bg-current opacity-30" />
            oder
            <span className="h-px flex-1 bg-current opacity-30" />
          </div>
          <button type="button" onClick={f.google} disabled={f.busy} className={skin.google}>
            <GoogleIcon />
            Mit Google anmelden
          </button>
          {mode === "login" && <p className={skin.note}>Alter Account nur mit Nutzername? Bitte zuerst normal anmelden und deine Google-Adresse als E-Mail eintragen. Danach klappt auch „Mit Google anmelden“ – mit deinem bisherigen Lernstand.</p>}
        </>
      )}
      {mode === "login" && (
        <>
          <button type="button" onClick={() => f.setMode("signup")} className={skin.link}>
            Noch keinen Account? Hier registrieren
          </button>
          <button type="button" onClick={() => f.setMode("forgot")} className={skin.link}>
            Passwort vergessen?
          </button>
        </>
      )}
      {(mode === "signup" || mode === "forgot") && (
        <button type="button" onClick={() => f.setMode("login")} className={skin.link}>
          Zurück zur Anmeldung
        </button>
      )}
      <p className={skin.note}>
        {mode === "signup"
          ? "Nach der Registrierung bekommst du einen Bestätigungslink per E-Mail. Dein Lernstand wird gespeichert und ist auf Handy und Laptop gleich."
          : mode === "login"
            ? "Anmelden mit E-Mail-Adresse oder Nutzername. Dein Lernstand ist auf Handy und Laptop gleich."
            : null}
      </p>
    </>
  );
}

function GoogleIcon() {
  return (
    <svg aria-hidden viewBox="0 0 48 48" className="h-5 w-5 shrink-0">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
