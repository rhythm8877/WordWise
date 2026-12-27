// Records one spoken word in the browser, then tidies it up for scoring.
// Tidying means trimming the silence around the word and evening out the volume. The sounds
// themselves are not changed, so a wrong pronunciation still scores as a wrong pronunciation.

const CHUNK = 1024; // samples per volume reading, about 21 ms
const RATE = 16000; // what Azure expects
const MAX_SECONDS = 8;
const SILENCE_AFTER_WORD = 1.0;

const WORKLET = `registerProcessor("capture", class extends AudioWorkletProcessor {
  constructor() { super(); this.buffer = new Float32Array(${CHUNK}); this.used = 0; }
  process([input]) {
    const data = input[0];
    if (data) {
      for (const sample of data) {
        this.buffer[this.used++] = sample;
        if (this.used === ${CHUNK}) { this.port.postMessage(this.buffer.slice()); this.used = 0; }
      }
    }
    return true;
  }
});`;

// Finds the spoken word in a list of volume readings. Returns { start, end } or null.
// Short bumps, such as a trackpad click, are ignored.
export function findSpeech(levels, chunkSeconds) {
  const sorted = [...levels].sort((a, b) => a - b);
  const background = sorted[Math.floor(sorted.length * 0.1)] || 0;
  const loudest = sorted[Math.floor(sorted.length * 0.99)] || 0;
  const threshold = Math.max(0.0008, background * 2.5, loudest * 0.08);
  const maxGap = 0.3 / chunkSeconds;

  let best = null;
  let current = null;
  levels.forEach((level, i) => {
    if (level < threshold) return;
    if (!current || i - current.end > maxGap) current = { start: i, end: i, loud: 0, energy: 0 };
    current.end = i;
    current.loud += 1;
    current.energy += level * level;
    if (current.loud * chunkSeconds >= 0.08 && (!best || current.energy > best.energy)) best = current;
  });
  return best;
}

async function toAzureRate(samples, rate) {
  const offline = new OfflineAudioContext(1, Math.ceil((samples.length * RATE) / rate), RATE);
  const buffer = offline.createBuffer(1, samples.length, rate);
  buffer.copyToChannel(samples, 0);
  const source = offline.createBufferSource();
  source.buffer = buffer;
  source.connect(offline.destination);
  source.start();
  return (await offline.startRendering()).getChannelData(0);
}

function tidy(samples) {
  const sizes = Float32Array.from(samples, Math.abs).sort();
  // Uses the 99.5th percentile, so one stray click doesn't decide the volume.
  const loud = sizes[Math.floor(sizes.length * 0.995)] || 1;
  const gain = Math.min(40, 0.6 / loud);
  const lead = RATE * 0.5;
  const pcm = new Int16Array(lead + samples.length + RATE);
  const fade = RATE * 0.02;
  samples.forEach((sample, i) => {
    const edge = Math.min(1, i / fade, (samples.length - 1 - i) / fade);
    pcm[lead + i] = Math.max(-1, Math.min(1, sample * gain * edge)) * 32767;
  });
  return pcm;
}

export function toWav(pcm) {
  const view = new DataView(new ArrayBuffer(44));
  const text = (at, value) => [...value].forEach((char, i) => view.setUint8(at + i, char.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + pcm.byteLength, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, pcm.byteLength, true);
  return new Blob([view, pcm], { type: "audio/wav" });
}

// Records until the word is over, finish() is called, or time runs out.
// Resolves to { pcm, peak, hasWord }, where peak is the loudest volume before tidying.
export async function recordWord({ context, stream, onStart, onVolume, onFinishReady }) {
  await context.resume();
  const moduleUrl = URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" }));
  await context.audioWorklet.addModule(moduleUrl).finally(() => URL.revokeObjectURL(moduleUrl));

  const source = context.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(context, "capture", { numberOfOutputs: 0 });
  const chunkSeconds = CHUNK / context.sampleRate;
  const chunks = [];
  const levels = [];

  await new Promise((resolve) => {
    const backup = setTimeout(resolve, (MAX_SECONDS + 1) * 1000); // in case no audio arrives at all
    const stop = () => {
      clearTimeout(backup);
      resolve();
    };
    onFinishReady(stop);
    node.port.onmessage = ({ data }) => {
      if (!chunks.length) onStart();
      const volume = Math.sqrt(data.reduce((sum, value) => sum + value * value, 0) / data.length);
      chunks.push(data);
      levels.push(volume);
      onVolume(volume);
      const speech = findSpeech(levels, chunkSeconds);
      const quietFor = speech ? (levels.length - 1 - speech.end) * chunkSeconds : 0;
      if (quietFor >= SILENCE_AFTER_WORD || levels.length * chunkSeconds >= MAX_SECONDS) stop();
    };
    source.connect(node);
  });
  node.port.onmessage = null;
  source.disconnect();

  if (!chunks.length) return { pcm: null, peak: 0 };
  const all = new Float32Array(chunks.length * CHUNK);
  chunks.forEach((chunk, i) => all.set(chunk, i * CHUNK));

  // Keep a little air around the word, so soft first and last sounds are not cut off.
  const found = findSpeech(levels, chunkSeconds);
  const speech = found || { start: 0, end: levels.length - 1 };
  const air = Math.ceil(0.25 / chunkSeconds);
  const from = Math.max(0, speech.start - air) * CHUNK;
  const to = Math.min(levels.length, speech.end + 1 + air) * CHUNK;
  const samples = await toAzureRate(all.slice(from, to), context.sampleRate);
  // A very short recording can be all word and no silence, so nothing stands out. Score it anyway.
  const hasWord = Boolean(found) || levels.length * chunkSeconds < 1.5;
  return { pcm: tidy(samples), peak: Math.max(...levels), hasWord };
}
