import { audioUrl } from "./api";

let currentAudio = null;
let finishCurrent = null;

export function stopExample() {
  currentAudio?.pause();
  currentAudio = null;
  if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
  finishCurrent?.();
  finishCurrent = null;
}

function playAzure(wordId) {
  return new Promise((resolve, reject) => {
    const audio = new Audio(audioUrl(wordId));
    currentAudio = audio;
    finishCurrent = resolve;
    audio.onended = resolve;
    audio.onerror = reject;
    audio.play().catch(reject);
  });
}

// Plays the learner's own recording. Resolves to false if the browser refuses.
export function playRecording(blob) {
  stopExample();
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  currentAudio = audio;
  return new Promise((resolve) => {
    finishCurrent = () => resolve(true);
    audio.onended = finishCurrent;
    audio.onerror = () => resolve(false);
    audio.play().catch(() => resolve(false));
  }).finally(() => URL.revokeObjectURL(url));
}

async function findUsVoice() {
  if (typeof speechSynthesis === "undefined") return null;
  const pick = () => speechSynthesis.getVoices().find((v) => v.lang.replace("_", "-") === "en-US");
  if (pick()) return pick();
  // Some browsers load their voices a moment after the first request.
  await new Promise((resolve) => {
    speechSynthesis.addEventListener("voiceschanged", resolve, { once: true });
    setTimeout(resolve, 800);
  });
  return pick() || null;
}

// Resolves to "azure", "browser" or "unavailable" once the example has finished playing.
export async function playExample(word, useAzure) {
  stopExample();
  if (useAzure) {
    try {
      await playAzure(word.id);
      return "azure";
    } catch {
      currentAudio = null;
      finishCurrent = null;
    }
  }
  const voice = await findUsVoice();
  if (!voice) return "unavailable";
  await new Promise((resolve) => {
    const utterance = new SpeechSynthesisUtterance(word.word);
    utterance.voice = voice;
    utterance.lang = "en-US";
    utterance.rate = 0.85;
    finishCurrent = resolve;
    utterance.onend = resolve;
    utterance.onerror = resolve;
    speechSynthesis.speak(utterance);
  });
  return "browser";
}
