/// <reference lib="webworker" />
// Web Worker: lädt Whisper einmal und transkribiert, ohne die Oberfläche zu blockieren.
import { env, pipeline } from "@huggingface/transformers";
import { MODEL_CACHE, WHISPER_DTYPE, WHISPER_MODEL } from "./config";
import type { FromWorker, ToWorker } from "./protocol";

env.allowLocalModels = false; // nur vom Hugging Face Hub laden …
env.useBrowserCache = true; // … und danach aus dem Browser-Cache
env.cacheKey = MODEL_CACHE;
const onnx = env.backends.onnx as { wasm?: { numThreads?: number; wasmPaths?: { mjs?: string; wasm?: string } | string } };
if (onnx.wasm) onnx.wasm.numThreads = 1; // ohne Cross-Origin-Isolation gibt es eh keine Threads

type Device = keyof typeof WHISPER_DTYPE;
type Asr = (audio: Float32Array, opts: Record<string, unknown>) => Promise<{ text: string } | { text: string }[]>;

const post = (m: FromWorker) => self.postMessage(m);
let loading: Promise<{ asr: Asr; device: Device }> | null = null;
let allowWebGPU = false; // kommt mit der ersten Nachricht (auf iPhone/iPad aus)
let lastPct = -1;

async function hasWebGPU() {
  try {
    const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
    return !!gpu && !!(await gpu.requestAdapter());
  } catch {
    return false;
  }
}

async function create(device: Device) {
  const asr = await pipeline("automatic-speech-recognition", WHISPER_MODEL, {
    device,
    dtype: WHISPER_DTYPE[device],
    progress_callback: (p: { status: string; progress?: number }) => {
      // nur ganze Prozent melden: sonst rendert die App bei jedem Datenpaket neu
      if (p.status !== "progress_total") return;
      const pct = Math.floor(p.progress ?? 0);
      if (pct !== lastPct) post({ type: "progress", progress: (lastPct = pct) });
    },
  });
  return { asr: asr as unknown as Asr, device };
}

function load(forceWasm = false) {
  if (!loading) {
    loading = (async () => {
      if (!forceWasm && allowWebGPU && (await hasWebGPU())) {
        try {
          return await create("webgpu");
        } catch (e) {
          console.warn("[whisper] WebGPU fehlgeschlagen, nutze WASM", e);
        }
      }
      return create("wasm");
    })();
    loading.then(
      ({ device }) => post({ type: "ready", device }),
      () => (loading = null), // nächster Versuch lädt neu
    );
  }
  return loading;
}

async function transcribe(audio: Float32Array) {
  let model = await load();
  const run = (m: typeof model) => m.asr(audio, { chunk_length_s: 30, stride_length_s: 5 });
  let out;
  try {
    out = await run(model);
  } catch (e) {
    if (model.device !== "webgpu") throw e;
    console.warn("[whisper] WebGPU-Lauf fehlgeschlagen, nutze WASM", e);
    loading = null;
    model = await load(true);
    out = await run(model);
  }
  const text = (Array.isArray(out) ? out.map((o) => o.text).join(" ") : out.text)
    .replace(/\[[^\]]*\]/g, "") // [BLANK_AUDIO], [Music] …
    .replace(/\s+/g, " ")
    .trim();
  return text;
}

self.addEventListener("message", async (e: MessageEvent<ToWorker>) => {
  const msg = e.data;
  if (msg.type === "load") {
    allowWebGPU = msg.webgpu;
    // Ohne WebGPU reicht die schlanke CPU-Laufzeit (statt der großen „asyncify“-Variante für die GPU): weniger Speicher
    const paths = onnx.wasm?.wasmPaths;
    if (!allowWebGPU && paths && typeof paths === "object")
      for (const k of ["mjs", "wasm"] as const) paths[k] = paths[k]?.replace(".asyncify.", ".");
    load().catch((err) => post({ type: "error", stage: "load", message: String(err?.message ?? err) }));
  } else if (msg.type === "transcribe") {
    try {
      post({ type: "result", id: msg.id, text: await transcribe(msg.audio) });
    } catch (err) {
      const stage = loading ? "transcribe" : "load";
      post({ type: "error", id: msg.id, stage, message: String((err as Error)?.message ?? err) });
    }
  }
});
