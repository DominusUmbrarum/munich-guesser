/// <reference lib="webworker" />
// Web Worker: lädt Whisper einmal und transkribiert, ohne die Oberfläche zu blockieren.
import { env, pipeline } from "@huggingface/transformers";
import { WHISPER_DTYPE, WHISPER_MODEL } from "./config";
import type { FromWorker, ToWorker } from "./protocol";

env.allowLocalModels = false; // nur vom Hugging Face Hub laden …
env.useBrowserCache = true; // … und danach aus dem Browser-Cache

type Device = keyof typeof WHISPER_DTYPE;
type Asr = (audio: Float32Array, opts: Record<string, unknown>) => Promise<{ text: string } | { text: string }[]>;

const post = (m: FromWorker) => self.postMessage(m);
let loading: Promise<{ asr: Asr; device: Device }> | null = null;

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
      if (p.status === "progress_total") post({ type: "progress", progress: p.progress ?? 0 });
    },
  });
  return { asr: asr as unknown as Asr, device };
}

function load(forceWasm = false) {
  if (!loading) {
    loading = (async () => {
      if (!forceWasm && (await hasWebGPU())) {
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
