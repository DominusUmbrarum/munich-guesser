// Spracheingabe: Whisper läuft komplett im Browser (Transformers.js), keine API, keine Kosten.
// Modell hier wechseln, z. B. "onnx-community/whisper-small.en" (genauer, aber größerer Download).
export const WHISPER_MODEL = "onnx-community/whisper-base.en";

/** Quantisierte Gewichte je Gerät: q4 läuft auf der GPU nativ, q8 ist auf der CPU (WASM) am schnellsten. */
export const WHISPER_DTYPE = { webgpu: "q4", wasm: "q8" } as const;

/** Längste Aufnahme, danach wird automatisch gestoppt */
export const MAX_RECORD_SECONDS = 90;
