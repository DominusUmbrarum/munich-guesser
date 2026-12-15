"use client";
// Schreibfläche zum Ausprobieren des Apple Pencil. Keine Handschrifterkennung, keine Server-Aufrufe.
// Drei Ebenen: Papier (Hintergrund), fertige Striche, aktueller Strich. Während des Schreibens wird nur die
// oberste Ebene neu gezeichnet (einmal pro Bildschirm-Frame), fertige Striche kommen beim Absetzen dazu.
import { useCallback, useEffect, useRef, useState } from "react";
import {
  BACKGROUNDS,
  COLORS,
  SIZES,
  STORAGE_KEY,
  bounds,
  emptyDoc,
  eraseAction,
  makePoint,
  parseSaved,
  perform,
  redo as redoDoc,
  strokeHit,
  undo as undoDoc,
  type Background,
  type Box,
  type Doc,
  type Saved,
  type Stroke,
} from "@/lib/pencil/model";
import { PAPER, drawBackground, pathFor } from "@/lib/pencil/render";

type Tool = "pen" | "eraser";
type Layers = { bg: HTMLCanvasElement; ink: HTMLCanvasElement; live: HTMLCanvasElement };

const ERASER_RADIUS = 10;

type Active = {
  pointerId: number;
  erase: boolean;
  t0: number;
  stroke: Stroke | null;
  predicted: number[][];
  lastX: number;
  lastY: number;
  erased: Set<string>;
  events: number;
};

export function PencilTest() {
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState<string>(COLORS[0].value);
  const [size, setSize] = useState<number>(SIZES[1].value);
  const [bg, setBg] = useState<Background>("blank");
  const [doc, setDoc] = useState<Doc>(() => emptyDoc());
  const [confirmClear, setConfirmClear] = useState(false);
  const [bgMenu, setBgMenu] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [info, setInfo] = useState("Stift: schreiben · Finger: ignoriert");

  const bgRef = useRef<HTMLCanvasElement>(null);
  const inkRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<HTMLCanvasElement>(null);
  const layers = useRef<{ readonly current: Layers | null }>({
    get current() {
      const bg = bgRef.current, ink = inkRef.current, live = liveRef.current;
      return bg && ink && live ? { bg, ink, live } : null;
    },
  }).current;
  const boxRef = useRef<HTMLDivElement>(null);
  const view = useRef({ w: 0, h: 0, dpr: 1, left: 0, top: 0 });
  const docRef = useRef(doc);
  const settings = useRef({ tool, color, size, bg });
  settings.current = { tool, color, size, bg };
  const paths = useRef(new Map<string, Path2D>());
  const boxes = useRef(new Map<string, Box>());
  const active = useRef<Active | null>(null);
  const frame = useRef(0);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loaded = useRef(false);
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flash = useCallback((msg: string) => {
    setNote(msg);
    if (noteTimer.current) clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(() => setNote(null), 2500);
  }, []);

  /* ---------------- Zeichnen ---------------- */

  const ctxOf = (c: HTMLCanvasElement) => c.getContext("2d")!;

  const pathOf = useCallback((s: Stroke) => {
    let p = paths.current.get(s.id);
    if (!p) {
      p = pathFor(s.points, s, true);
      paths.current.set(s.id, p);
    }
    return p;
  }, []);

  const boxOf = useCallback((s: Stroke) => {
    let b = boxes.current.get(s.id);
    if (!b) {
      b = bounds(s.points);
      boxes.current.set(s.id, b);
    }
    return b;
  }, []);

  const drawPaper = useCallback(() => {
    const l = layers.current;
    if (!l) return;
    const { w, h } = view.current;
    drawBackground(ctxOf(l.bg), w, h, settings.current.bg);
  }, []);

  /** Alle fertigen Striche neu (nach Rückgängig, Radieren, Drehen …). `hide` = gerade wegradierte. */
  const drawInk = useCallback(
    (hide?: Set<string>) => {
      const l = layers.current;
      if (!l) return;
      const ctx = ctxOf(l.ink);
      const { w, h } = view.current;
      ctx.clearRect(0, 0, w, h);
      for (const s of docRef.current.strokes) {
        if (hide?.has(s.id)) continue;
        ctx.fillStyle = s.color;
        ctx.fill(pathOf(s));
      }
    },
    [pathOf],
  );

  /** Oberste Ebene: aktueller Strich (plus vorhergesagte Punkte, falls der Browser sie liefert) bzw. Radierer-Kreis. */
  const drawLive = useCallback(() => {
    frame.current = 0;
    const l = layers.current;
    if (!l) return;
    const ctx = ctxOf(l.live);
    const { w, h } = view.current;
    ctx.clearRect(0, 0, w, h);
    const a = active.current;
    if (!a) return;
    if (a.stroke) {
      const pts = a.predicted.length ? [...a.stroke.points, ...a.predicted] : a.stroke.points;
      ctx.fillStyle = a.stroke.color;
      ctx.fill(pathFor(pts, a.stroke, false));
    } else if (a.erase) {
      ctx.beginPath();
      ctx.arc(a.lastX, a.lastY, ERASER_RADIUS, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(28,28,30,0.08)";
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "rgba(28,28,30,0.55)";
      ctx.stroke();
    }
  }, []);

  const schedule = useCallback(() => {
    if (!frame.current) frame.current = requestAnimationFrame(drawLive);
  }, [drawLive]);

  /* ---------------- Speichern ---------------- */

  const saveNow = useCallback(() => {
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    if (!loaded.current) return;
    const { w, h, dpr } = view.current;
    const s = settings.current;
    const data: Saved = {
      version: 1,
      savedAt: Date.now(),
      canvas: { width: w, height: h, dpr },
      background: s.bg,
      color: s.color,
      size: s.size,
      strokes: docRef.current.strokes,
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      flash("Browser-Speicher voll – bitte als PNG sichern und löschen");
    }
  }, [flash]);

  const saveSoon = useCallback(() => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(saveNow, 400);
  }, [saveNow]);

  /** Neuer Stand: Ref sofort (für die Ereignisse), State für die Knöpfe, dann speichern. */
  const update = useCallback(
    (next: Doc, redraw: boolean) => {
      if (next === docRef.current) return;
      docRef.current = next;
      setDoc(next);
      if (redraw) drawInk();
      saveSoon();
    },
    [drawInk, saveSoon],
  );

  /* ---------------- Laden, Größe, Pixeldichte ---------------- */

  useEffect(() => {
    const saved = parseSaved(localStorage.getItem(STORAGE_KEY));
    if (saved) {
      docRef.current = emptyDoc(saved.strokes);
      setDoc(docRef.current);
      setBg(saved.background);
      setColor(saved.color);
      setSize(saved.size);
      settings.current = { ...settings.current, bg: saved.background, color: saved.color, size: saved.size };
    }
    loaded.current = true;

    const box = boxRef.current!;
    const resize = () => {
      const l = layers.current;
      if (!l) return;
      const rect = box.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      view.current = { w: rect.width, h: rect.height, dpr, left: rect.left, top: rect.top };
      for (const c of [l.bg, l.ink, l.live]) {
        c.width = Math.round(rect.width * dpr);
        c.height = Math.round(rect.height * dpr);
        c.style.width = `${rect.width}px`;
        c.style.height = `${rect.height}px`;
        ctxOf(c).setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      drawPaper();
      drawInk();
      drawLive();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(box);
    resize();
    return () => ro.disconnect();
  }, [drawInk, drawLive, drawPaper]);

  useEffect(() => {
    drawPaper();
    saveSoon();
  }, [bg, drawPaper, saveSoon]);

  useEffect(() => {
    saveSoon();
  }, [color, size, saveSoon]);

  // Beim Verlassen / in den Hintergrund: sofort speichern
  useEffect(() => {
    const flush = () => saveNow();
    const onVis = () => document.visibilityState === "hidden" && saveNow();
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVis);
      saveNow();
    };
  }, [saveNow]);

  // Seite festsetzen: kein Scrollen, kein Gummiband, kein Zoomen, kein Markieren
  useEffect(() => {
    const html = document.documentElement, body = document.body;
    const prev = [html.style.overflow, body.style.overflow, html.style.overscrollBehavior, body.style.overscrollBehavior];
    html.style.overflow = body.style.overflow = "hidden";
    html.style.overscrollBehavior = body.style.overscrollBehavior = "none";
    const block = (e: Event) => e.preventDefault();
    document.addEventListener("gesturestart", block, { passive: false });
    document.addEventListener("gesturechange", block, { passive: false });
    document.addEventListener("selectstart", block);
    return () => {
      [html.style.overflow, body.style.overflow, html.style.overscrollBehavior, body.style.overscrollBehavior] = prev;
      document.removeEventListener("gesturestart", block);
      document.removeEventListener("gesturechange", block);
      document.removeEventListener("selectstart", block);
    };
  }, []);

  /* ---------------- Stift-Ereignisse ---------------- */

  useEffect(() => {
    const live = layers.current!.live;
    const pos = (e: PointerEvent) => ({ x: e.clientX - view.current.left, y: e.clientY - view.current.top });
    const pressureOf = (e: PointerEvent, input: Stroke["input"]) => (input === "pen" ? (e.pressure > 0 ? e.pressure : 0.2) : 0.5);
    const isEraserButton = (e: PointerEvent) => e.button === 5 || (e.buttons & 32) !== 0;

    const eraseAlong = (a: Active, x: number, y: number) => {
      let hit = false;
      for (const s of docRef.current.strokes) {
        if (a.erased.has(s.id)) continue;
        if (strokeHit(s, boxOf(s), a.lastX, a.lastY, x, y, ERASER_RADIUS)) {
          a.erased.add(s.id);
          hit = true;
        }
      }
      a.lastX = x;
      a.lastY = y;
      if (hit) drawInk(a.erased);
    };

    const addPoint = (a: Active, e: PointerEvent) => {
      const { x, y } = pos(e);
      if (a.erase) return eraseAlong(a, x, y);
      const s = a.stroke!;
      const last = s.points[s.points.length - 1];
      if (last && Math.abs(last[0] - x) < 0.05 && Math.abs(last[1] - y) < 0.05) return;
      s.points.push(makePoint(x, y, pressureOf(e, s.input), e.timeStamp - a.t0));
      a.events++;
    };

    const down = (e: PointerEvent) => {
      setBgMenu(false);
      // Nur Stift (und Maus zum Testen am Laptop). Finger und Handballen werden komplett ignoriert.
      if (e.pointerType !== "pen" && e.pointerType !== "mouse") return;
      if (active.current) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      e.preventDefault();
      try {
        live.setPointerCapture(e.pointerId);
      } catch {}
      const { x, y } = pos(e);
      const erase = settings.current.tool === "eraser" || isEraserButton(e);
      const input: Stroke["input"] = e.pointerType === "pen" ? "pen" : "mouse";
      const a: Active = { pointerId: e.pointerId, erase, t0: e.timeStamp, stroke: null, predicted: [], lastX: x, lastY: y, erased: new Set(), events: 1 };
      if (erase) {
        eraseAlong(a, x, y);
      } else {
        const { color: c, size: sz } = settings.current;
        a.stroke = { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, start: Date.now(), color: c, size: sz, input, points: [makePoint(x, y, pressureOf(e, input), 0)] };
      }
      active.current = a;
      schedule();
    };

    const move = (e: PointerEvent) => {
      const a = active.current;
      if (!a || e.pointerId !== a.pointerId) return;
      e.preventDefault();
      // Alle Zwischenpunkte seit dem letzten Ereignis (bis 240 Hz beim Apple Pencil), sonst wird es eckig
      const list = typeof e.getCoalescedEvents === "function" ? e.getCoalescedEvents() : [];
      for (const ev of list.length ? list : [e]) addPoint(a, ev);
      if (a.stroke) {
        const pred = typeof e.getPredictedEvents === "function" ? e.getPredictedEvents() : [];
        a.predicted = pred.map((ev) => {
          const p = pos(ev);
          return [p.x, p.y, pressureOf(ev, a.stroke!.input)];
        });
      }
      schedule();
    };

    const up = (e: PointerEvent) => {
      const a = active.current;
      if (!a || e.pointerId !== a.pointerId) return;
      active.current = null;
      try {
        live.releasePointerCapture(e.pointerId);
      } catch {}
      if (a.erase) {
        update(perform(docRef.current, eraseAction(docRef.current.strokes, a.erased)), false);
        drawInk();
      } else if (a.stroke) {
        // Letzter Punkt (beim Stift hat pointerup oft Druck 0 – dann weglassen)
        if (e.type === "pointerup" && (a.stroke.input !== "pen" || e.pressure > 0)) addPoint(a, e);
        const s = a.stroke;
        const ctx = ctxOf(layers.current!.ink);
        ctx.fillStyle = s.color;
        ctx.fill(pathOf(s));
        update(perform(docRef.current, { type: "add", stroke: s }), false);
        const dur = s.points[s.points.length - 1][3];
        const hz = dur > 30 ? Math.round(((s.points.length - 1) * 1000) / dur) : 0;
        const maxP = Math.max(...s.points.map((p) => p[2]));
        setInfo(
          s.input === "pen"
            ? `Stift · ${s.points.length} Punkte${hz ? ` · ~${hz} Hz` : ""} · Druck bis ${maxP.toFixed(2)}`
            : `Maus · ${s.points.length} Punkte${hz ? ` · ~${hz} Hz` : ""} · Druck simuliert`,
        );
      }
      drawLive();
    };

    // Touch-Ereignisse auf der Fläche schlucken: kein Scrollen, kein Doppeltipp-Zoom, keine Lupe
    const blockTouch = (e: TouchEvent) => e.cancelable && e.preventDefault();
    const blockMenu = (e: Event) => e.preventDefault();

    live.addEventListener("pointerdown", down);
    live.addEventListener("pointermove", move);
    live.addEventListener("pointerup", up);
    live.addEventListener("pointercancel", up);
    live.addEventListener("lostpointercapture", up);
    live.addEventListener("touchstart", blockTouch, { passive: false });
    live.addEventListener("touchmove", blockTouch, { passive: false });
    live.addEventListener("contextmenu", blockMenu);
    return () => {
      live.removeEventListener("pointerdown", down);
      live.removeEventListener("pointermove", move);
      live.removeEventListener("pointerup", up);
      live.removeEventListener("pointercancel", up);
      live.removeEventListener("lostpointercapture", up);
      live.removeEventListener("touchstart", blockTouch);
      live.removeEventListener("touchmove", blockTouch);
      live.removeEventListener("contextmenu", blockMenu);
    };
  }, [boxOf, drawInk, drawLive, pathOf, schedule, update]);

  /* ---------------- Werkzeuge ---------------- */

  const canUndo = doc.undo.length > 0;
  const canRedo = doc.redo.length > 0;
  const doUndo = useCallback(() => update(undoDoc(docRef.current), true), [update]);
  const doRedo = useCallback(() => update(redoDoc(docRef.current), true), [update]);
  const doClear = () => {
    update(perform(docRef.current, { type: "clear", strokes: docRef.current.strokes }), true);
    setConfirmClear(false);
  };

  // Laptop: Strg/⌘+Z, Strg/⌘+Umschalt+Z bzw. Strg+Y, P = Stift, E = Radierer
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const k = e.key.toLowerCase();
      if (mod && k === "z") {
        e.preventDefault();
        if (e.shiftKey) doRedo();
        else doUndo();
      } else if (mod && k === "y") {
        e.preventDefault();
        doRedo();
      } else if (!mod && k === "e") setTool("eraser");
      else if (!mod && k === "p") setTool("pen");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [doRedo, doUndo]);

  const exportPng = () => {
    const strokes = docRef.current.strokes;
    const { w, h, dpr } = view.current;
    // Auch Striche außerhalb des aktuellen Ausschnitts (z. B. nach dem Drehen) mitnehmen
    let ew = w, eh = h;
    for (const s of strokes) {
      const b = boxOf(s);
      ew = Math.max(ew, b.maxX + s.size + 8);
      eh = Math.max(eh, b.maxY + s.size + 8);
    }
    const scale = Math.min(dpr, 8192 / Math.max(ew, eh));
    const c = document.createElement("canvas");
    c.width = Math.round(ew * scale);
    c.height = Math.round(eh * scale);
    const ctx = ctxOf(c);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawBackground(ctx, ew, eh, settings.current.bg);
    for (const s of strokes) {
      ctx.fillStyle = s.color;
      ctx.fill(pathOf(s));
    }
    // Synchron in eine Datei umwandeln, damit das Teilen-Menü auf dem iPad noch als Nutzeraktion gilt
    const bin = atob(c.toDataURL("image/png").split(",")[1]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const name = `pencil-test-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.png`;
    const file = new File([bytes], name, { type: "image/png" });
    const download = () => {
      const url = URL.createObjectURL(file);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      flash("PNG exportiert");
    };
    const touchDevice = navigator.maxTouchPoints > 1 && matchMedia("(pointer: coarse)").matches;
    if (touchDevice && navigator.canShare?.({ files: [file] })) {
      navigator.share({ files: [file], title: name }).catch((err: unknown) => {
        if ((err as { name?: string })?.name !== "AbortError") download();
      });
    } else {
      download();
    }
  };

  /* ---------------- Oberfläche ---------------- */

  return (
    <div
      ref={boxRef}
      className="fixed inset-0 select-none overflow-hidden"
      style={{ background: PAPER, touchAction: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none", overscrollBehavior: "none" }}
    >
      <title>Pencil-Test</title>
      <meta name="robots" content="noindex, nofollow" />
      <canvas
        ref={bgRef}
        className="pointer-events-none absolute left-0 top-0"
        aria-hidden
      />
      <canvas
        ref={inkRef}
        className="pointer-events-none absolute left-0 top-0"
        aria-hidden
      />
      <canvas
        ref={liveRef}
        className="absolute left-0 top-0"
        style={{ touchAction: "none", cursor: tool === "eraser" ? "cell" : "crosshair" }}
        aria-label="Schreibfläche"
      />

      {/* Werkzeugleiste */}
      <div
        className="absolute inset-x-0 mx-auto flex w-fit max-w-[calc(100vw-16px)] flex-wrap items-center justify-center gap-1 rounded-[22px] border border-black/[0.07] bg-white/90 p-1.5 text-[#1C1C1E] shadow-[0_8px_30px_-12px_rgba(0,0,0,0.35)] backdrop-blur-md"
        style={{ top: "max(env(safe-area-inset-top), 10px)", touchAction: "manipulation" }}
      >
        <Group>
          <ToolBtn label="Stift" active={tool === "pen"} onClick={() => setTool("pen")}>
            <PenIcon />
          </ToolBtn>
          <ToolBtn label="Radierer (löscht ganze Striche)" active={tool === "eraser"} onClick={() => setTool("eraser")}>
            <EraserIcon />
          </ToolBtn>
        </Group>
        <Sep />
        <Group>
          {SIZES.map((s) => (
            <ToolBtn
              key={s.id}
              label={`Strichstärke ${s.label}`}
              active={size === s.value && tool === "pen"}
              onClick={() => {
                setSize(s.value);
                setTool("pen");
              }}
            >
              <span className="block rounded-full" style={{ width: s.value * 1.7 + 2, height: s.value * 1.7 + 2, background: color }} />
            </ToolBtn>
          ))}
        </Group>
        <Sep />
        <Group>
          {COLORS.map((c) => (
            <ToolBtn
              key={c.id}
              label={`Farbe ${c.label}`}
              active={color === c.value && tool === "pen"}
              onClick={() => {
                setColor(c.value);
                setTool("pen");
              }}
            >
              <span className="block h-6 w-6 rounded-full ring-1 ring-black/10" style={{ background: c.value }} />
            </ToolBtn>
          ))}
        </Group>
        <Sep />
        <Group>
          <ToolBtn label="Rückgängig" disabled={!canUndo} onClick={doUndo}>
            <UndoIcon />
          </ToolBtn>
          <ToolBtn label="Wiederholen" disabled={!canRedo} onClick={doRedo}>
            <UndoIcon flip />
          </ToolBtn>
        </Group>
        <Sep />
        <div className="relative">
          <ToolBtn label={`Hintergrund: ${BACKGROUNDS.find((b) => b.id === bg)?.label}`} active={bgMenu} onClick={() => setBgMenu((v) => !v)}>
            <BgIcon bg={bg} />
          </ToolBtn>
          {bgMenu && (
            <div className="absolute left-1/2 top-[calc(100%+10px)] z-10 flex -translate-x-1/2 gap-1 rounded-[20px] border border-black/[0.07] bg-white p-1.5 shadow-[0_8px_30px_-12px_rgba(0,0,0,0.35)]">
              {BACKGROUNDS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    setBg(b.id);
                    setBgMenu(false);
                  }}
                  aria-pressed={bg === b.id}
                  className={`flex h-12 items-center gap-2 rounded-2xl px-3 text-[15px] font-medium ${bg === b.id ? "bg-[#1C1C1E] text-white" : "hover:bg-black/[0.06] active:bg-black/10"}`}
                >
                  <BgIcon bg={b.id} />
                  {b.label}
                </button>
              ))}
            </div>
          )}
        </div>
        <Sep />
        <Group>
          <ToolBtn label="Als PNG exportieren" onClick={exportPng}>
            <span className="flex flex-col items-center leading-none">
              <DownloadIcon />
              <span className="mt-0.5 text-[10px] font-semibold tracking-wide">PNG</span>
            </span>
          </ToolBtn>
          <ToolBtn label="Alles löschen" disabled={doc.strokes.length === 0} onClick={() => setConfirmClear(true)}>
            <TrashIcon />
          </ToolBtn>
        </Group>
      </div>

      {/* Info unten: hilft beim Ausprobieren (Druck, Abtastrate) */}
      <div
        className="pointer-events-none absolute left-3 text-[12px] tabular-nums text-black/40"
        style={{ bottom: "max(env(safe-area-inset-bottom), 10px)" }}
      >
        {info} · {doc.strokes.length} Striche · lokal gespeichert
      </div>

      {note && (
        <div
          role="status"
          className="pointer-events-none absolute left-1/2 -translate-x-1/2 rounded-full bg-[#1C1C1E] px-4 py-2 text-sm text-white shadow-lg"
          style={{ bottom: "max(calc(env(safe-area-inset-bottom) + 36px), 46px)" }}
        >
          {note}
        </div>
      )}

      {confirmClear && (
        <div className="absolute inset-0 grid place-items-center bg-black/30 p-6" style={{ touchAction: "manipulation" }} onClick={() => setConfirmClear(false)}>
          <div role="alertdialog" aria-modal="true" aria-labelledby="clear-title" className="w-full max-w-sm rounded-3xl bg-white p-6 text-[#1C1C1E] shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <p id="clear-title" className="text-lg font-semibold">
              Alles löschen?
            </p>
            <p className="mt-1 text-[15px] text-black/60">Alle {doc.strokes.length} Striche werden entfernt. Mit „Rückgängig“ holst du sie zurück.</p>
            <div className="mt-6 flex gap-3">
              <button type="button" autoFocus onClick={() => setConfirmClear(false)} className="h-12 flex-1 rounded-2xl bg-black/[0.06] font-medium active:bg-black/10">
                Abbrechen
              </button>
              <button type="button" onClick={doClear} className="h-12 flex-1 rounded-2xl bg-[#D2352A] font-medium text-white active:brightness-95">
                Alles löschen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------- kleine Bausteine ---------------- */

function Group({ children }: { children: React.ReactNode }) {
  return <div className="flex items-center gap-0.5">{children}</div>;
}

function Sep() {
  return <div className="mx-0.5 hidden h-8 w-px bg-black/10 sm:block" aria-hidden />;
}

function ToolBtn({ label, active, disabled, onClick, children }: { label: string; active?: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={`grid h-12 w-11 place-items-center rounded-2xl transition-colors disabled:opacity-30 ${active ? "bg-black/[0.09] ring-2 ring-[#1C1C1E]" : "hover:bg-black/[0.06] active:bg-black/10"}`}
    >
      {children}
    </button>
  );
}

const svg = { width: 24, height: 24, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };

function PenIcon() {
  return (
    <svg {...svg}>
      <path d="M15.5 4.5l4 4L9 19l-5 1 1-5L15.5 4.5z" />
      <path d="M13.5 6.5l4 4" />
    </svg>
  );
}
function EraserIcon() {
  return (
    <svg {...svg}>
      <path d="M8.5 20H20" />
      <path d="M4.6 14.6l9.2-9.2a2 2 0 012.8 0l3 3a2 2 0 010 2.8L12 18.8a4 4 0 01-2.8 1.2H8.4L4.6 16.2a1.1 1.1 0 010-1.6z" />
      <path d="M9 10l6 6" />
    </svg>
  );
}
function UndoIcon({ flip }: { flip?: boolean }) {
  return (
    <svg {...svg} style={flip ? { transform: "scaleX(-1)" } : undefined}>
      <path d="M9 14L4 9l5-5" />
      <path d="M4 9h10.5a5.5 5.5 0 010 11H11" />
    </svg>
  );
}
function DownloadIcon() {
  return (
    <svg {...svg} width={20} height={20}>
      <path d="M12 4v11M7 10.5l5 5 5-5" />
      <path d="M5 20h14" />
    </svg>
  );
}
function BgIcon({ bg }: { bg: Background }) {
  return (
    <svg {...svg} strokeWidth={1.4}>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      {bg === "grid" && <path d="M9.3 4v16M14.7 4v16M4 9.3h16M4 14.7h16" opacity={0.6} />}
      {bg === "lines" && <path d="M4 9h16M4 13h16M4 17h16" opacity={0.6} />}
    </svg>
  );
}
function TrashIcon() {
  return (
    <svg {...svg}>
      <path d="M4 7h16" />
      <path d="M10 11v6M14 11v6" />
      <path d="M6 7l1 12a2 2 0 002 2h6a2 2 0 002-2l1-12" />
      <path d="M9 7V4h6v3" />
    </svg>
  );
}
