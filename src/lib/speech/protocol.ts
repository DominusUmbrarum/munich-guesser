// Nachrichten zwischen App und Whisper-Worker
export type ToWorker = { type: "load"; webgpu: boolean } | { type: "transcribe"; id: number; audio: Float32Array };

export type FromWorker =
  | { type: "progress"; progress: number }
  | { type: "ready"; device: "webgpu" | "wasm" }
  | { type: "result"; id: number; text: string }
  | { type: "error"; id?: number; stage: "load" | "transcribe"; message: string };
