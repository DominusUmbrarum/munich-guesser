"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { MAX_RECORD_SECONDS, WEBGPU_ON_IOS } from "./config";
import { pickMimeType, SAMPLE_RATE, toWhisperAudio } from "./audio";
import type { FromWorker, ToWorker } from "./protocol";

// Ein Worker für die ganze Sitzung: das Modell bleibt geladen, auch wenn der Knopf zwischen Karten neu erscheint.
let worker: Worker | null = null;
let ready = false;
const listeners = new Set<(m: FromWorker) => void>();

function getWorker() {
  if (!worker) {
    worker = new Worker(new URL("./whisper.worker.ts", import.meta.url), { type: "module" });
    worker.addEventListener("message", (e: MessageEvent<FromWorker>) => {
      if (e.data.type === "ready") ready = true;
      listeners.forEach((l) => l(e.data));
    });
    worker.addEventListener("error", (e) => {
      listeners.forEach((l) => l({ type: "error", stage: "load", message: e.message || "Worker-Fehler" }));
      worker?.terminate();
      worker = null;
    });
    send({ type: "load", webgpu: WEBGPU_ON_IOS || !isIOS() });
    // Browser bitten, den Modell-Cache nicht bei Speicherknappheit zu löschen
    navigator.storage?.persist?.().catch(() => {});
  }
  return worker;
}
/** iPhone/iPad (iPadOS meldet sich als Mac mit Touch) */
function isIOS() {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);
}
function send(m: ToWorker, transfer: Transferable[] = []) {
  getWorker().postMessage(m, transfer);
}

export type VoiceState = "idle" | "recording" | "transcribing";

function micError(e: unknown) {
  const name = (e as DOMException)?.name;
  if (name === "NotAllowedError" || name === "SecurityError")
    return "Kein Zugriff aufs Mikrofon. Erlaube es in Safari unter „aA“ → Website-Einstellungen → Mikrofon und tippe dann erneut.";
  if (name === "NotFoundError") return "Kein Mikrofon gefunden.";
  if (name === "NotReadableError") return "Das Mikrofon wird gerade von einer anderen App benutzt.";
  return "Aufnahme konnte nicht gestartet werden.";
}

/** Mikrofon → Whisper (lokal im Browser) → `onText`. Das Modell wird erst beim ersten Antippen geladen. */
export function useVoiceInput(onText: (text: string) => void) {
  const [state, setState] = useState<VoiceState>("idle");
  const [seconds, setSeconds] = useState(0);
  const [loadProgress, setLoadProgress] = useState<number | null>(null); // null = nicht am Laden
  const [error, setError] = useState("");

  const onTextRef = useRef(onText);
  onTextRef.current = onText;
  const rec = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const jobId = useRef(0);

  const release = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }, []);

  /** Aufnahme verwerfen und ein noch laufendes Ergebnis ignorieren (z. B. beim Kartenwechsel) */
  const cancel = useCallback(() => {
    jobId.current++;
    if (rec.current?.state === "recording") {
      rec.current.onstop = null;
      rec.current.stop();
    }
    release();
    setState("idle");
    setError("");
  }, [release]);

  useEffect(() => {
    const onMsg = (m: FromWorker) => {
      if (m.type === "progress") setLoadProgress(m.progress);
      else if (m.type === "ready") setLoadProgress(null);
      else if (m.type === "result" && m.id === jobId.current) {
        setState("idle");
        if (m.text) onTextRef.current(m.text);
        else setError("Nichts verstanden. Sprich etwas lauter oder näher ans Mikrofon.");
      } else if (m.type === "error" && (m.id === undefined || m.id === jobId.current)) {
        console.error("[whisper]", m.message);
        setLoadProgress(null);
        // Ladefehler ohne Auftrag: laufende Aufnahme nicht abbrechen, aber nicht ewig auf ein Ergebnis warten
        setState((s) => (m.id !== undefined || s === "transcribing" ? "idle" : s));
        setError(
          m.stage === "load"
            ? "Die Spracherkennung konnte nicht geladen werden. Prüfe die Internetverbindung und tippe erneut aufs Mikrofon."
            : "Die Aufnahme konnte nicht umgewandelt werden. Bitte nochmal versuchen.",
        );
      }
    };
    listeners.add(onMsg);
    return () => {
      listeners.delete(onMsg);
      cancel();
    };
  }, [cancel]);

  const finish = useCallback(
    async (chunks: Blob[], type: string) => {
      release();
      const token = jobId.current;
      const blob = new Blob(chunks, { type: type || chunks[0]?.type || "audio/mp4" });
      if (!blob.size) {
        setState("idle");
        return setError("Es wurde nichts aufgenommen.");
      }
      setState("transcribing");
      try {
        const audio = await toWhisperAudio(blob);
        if (token !== jobId.current) return; // inzwischen verworfen
        if (audio.length < SAMPLE_RATE * 0.3) {
          setState("idle");
          return setError("Die Aufnahme war zu kurz.");
        }
        const id = ++jobId.current;
        const copy = audio.slice(); // eigener Puffer, damit er an den Worker übergeben werden kann
        send({ type: "transcribe", id, audio: copy }, [copy.buffer]);
      } catch (e) {
        if (token !== jobId.current) return;
        console.error("[whisper] Audio", e);
        setState("idle");
        setError("Die Aufnahme konnte nicht gelesen werden.");
      }
    },
    [release],
  );

  const begin = useCallback(async () => {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined")
      return setError("Dein Browser unterstützt keine Aufnahme. Bitte Safari oder Chrome aktuell halten.");
    try {
      getWorker(); // Modell lädt parallel zur ersten Aufnahme
      if (!ready) setLoadProgress((p) => p ?? 0);
    } catch (e) {
      console.error("[whisper] Worker", e);
      return setError("Die Spracherkennung konnte nicht gestartet werden.");
    }
    const token = jobId.current;
    let s: MediaStream;
    try {
      s = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
    } catch (e) {
      return setError(micError(e));
    }
    if (token !== jobId.current) return s.getTracks().forEach((t) => t.stop()); // inzwischen verworfen
    stream.current = s;
    const mimeType = pickMimeType();
    let r: MediaRecorder;
    try {
      r = new MediaRecorder(s, mimeType ? { mimeType } : undefined);
    } catch {
      r = new MediaRecorder(s);
    }
    const chunks: Blob[] = [];
    r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    r.onstop = () => finish(chunks, r.mimeType);
    rec.current = r;
    r.start(); // ohne Zeitscheiben: Safari liefert beim Stoppen eine vollständige mp4-Datei
    setSeconds(0);
    setState("recording");
    const t0 = Date.now();
    timer.current = setInterval(() => {
      const sec = Math.floor((Date.now() - t0) / 1000);
      setSeconds(sec);
      if (sec >= MAX_RECORD_SECONDS && r.state === "recording") r.stop();
    }, 250);
  }, [finish]);

  const starting = useRef(false);
  const start = useCallback(async () => {
    if (starting.current) return; // Doppeltipp während der Mikrofon-Abfrage
    starting.current = true;
    try {
      await begin();
    } finally {
      starting.current = false;
    }
  }, [begin]);

  const toggle = useCallback(() => {
    if (state === "recording") rec.current?.state === "recording" && rec.current.stop();
    else if (state === "idle") start();
  }, [state, start]);

  return { state, seconds, loadProgress, error, toggle, cancel };
}
