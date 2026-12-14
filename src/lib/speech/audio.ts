// Aufnahme → mono 16 kHz Float32Array, wie Whisper es erwartet.
export const SAMPLE_RATE = 16000;

/** Safari nimmt audio/mp4 auf, Chrome/Firefox webm; nimm das erste, was der Browser kann. */
export function pickMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined" || !MediaRecorder.isTypeSupported) return undefined;
  return ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"].find((t) => MediaRecorder.isTypeSupported(t));
}

export async function toWhisperAudio(blob: Blob): Promise<Float32Array> {
  const data = await blob.arrayBuffer();
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(data);
  } finally {
    ctx.close().catch(() => {});
  }

  // Kanäle zu mono mitteln
  const mono = new Float32Array(decoded.length);
  for (let c = 0; c < decoded.numberOfChannels; c++) {
    const ch = decoded.getChannelData(c);
    for (let i = 0; i < ch.length; i++) mono[i] += ch[i] / decoded.numberOfChannels;
  }
  if (decoded.sampleRate === SAMPLE_RATE) return mono;

  // Auf 16 kHz umrechnen (OfflineAudioContext filtert sauber; Notlösung: linear)
  try {
    const off = new OfflineAudioContext(1, Math.ceil(decoded.duration * SAMPLE_RATE), SAMPLE_RATE);
    const buf = off.createBuffer(1, mono.length, decoded.sampleRate);
    buf.copyToChannel(mono, 0);
    const src = off.createBufferSource();
    src.buffer = buf;
    src.connect(off.destination);
    src.start();
    return (await off.startRendering()).getChannelData(0);
  } catch {
    const ratio = decoded.sampleRate / SAMPLE_RATE;
    const out = new Float32Array(Math.floor(mono.length / ratio));
    for (let i = 0; i < out.length; i++) {
      const p = i * ratio;
      const j = Math.floor(p);
      out[i] = mono[j] + (mono[Math.min(j + 1, mono.length - 1)] - mono[j]) * (p - j);
    }
    return out;
  }
}
