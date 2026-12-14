"use client";
import type { ReactNode } from "react";
import { AUTH_BUTTON, AUTH_TITLE, type useAuthForm } from "@/lib/useAuthForm";
import { EMAIL_MAX, PASSWORD_MAX, PASSWORD_MIN, USERNAME_MAX } from "@/lib/validate";

type Form = ReturnType<typeof useAuthForm>;
type Skin = { input: string; title: string; error: string; info: string; link: string; note: string };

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
          placeholder={mode === "login" ? "Passwort" : `Passwort (mind. ${PASSWORD_MIN} Zeichen)`}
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
