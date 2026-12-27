// SAMPLE MODE ONLY. These scores are made up so the screens can be seen without Azure.
// Nothing here is used for, or mixed with, a real assessment, and nothing is saved.
import { AppError } from "./errors";

const SOUNDS = /tʃ|dʒ|aɪ|aʊ|eɪ|oʊ|ɔɪ|./gu;

export function startSampleAssessment({ ipa, attempt, onListening, onProcessing, onLevel }) {
  let frame, rejectRun, finish;
  const timers = [];
  const cleanUp = () => {
    cancelAnimationFrame(frame);
    timers.forEach(clearTimeout);
  };

  const result = new Promise((resolve, reject) => {
    rejectRun = reject;
    const startedAt = performance.now();
    onListening();
    const tick = (now) => {
      const t = (now - startedAt) / 1000;
      onLevel(Math.max(0, Math.sin(t * 5) * 0.6 + Math.sin(t * 13) * 0.4));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    const score = () => {
      const passing = attempt > 1;
      const phonemes = ipa.replace(/[ˈˌ]/g, "").match(SOUNDS).map((phoneme, index) => ({
        phoneme,
        score: passing ? 88 + ((index * 7) % 12) : index === 0 ? 38 : 66 + ((index * 11) % 25),
        heardAs: null,
      }));
      const average = Math.round(phonemes.reduce((sum, item) => sum + item.score, 0) / phonemes.length);
      resolve({ score: average, feedback: { errorType: null, heardText: null, phonemes } });
    };
    finish = () => {
      timers.forEach(clearTimeout);
      cancelAnimationFrame(frame);
      onProcessing();
      timers.push(setTimeout(score, 700));
    };
    timers.push(setTimeout(finish, 1900));
  }).finally(cleanUp);

  return {
    result,
    finish: () => finish(),
    cancel: () => {
      rejectRun(new AppError("cancelled"));
      cleanUp();
    },
  };
}
