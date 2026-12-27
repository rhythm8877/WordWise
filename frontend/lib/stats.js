import { weakestSound } from "./wordCheck";

// Adds one scored attempt to what we know about a word.
export function addAttempt(record, { score, passed, feedback }) {
  const weakest = weakestSound(feedback.phonemes);
  const isWorst = !record?.attempts || score < record.worst;
  return {
    attempts: (record?.attempts || 0) + 1,
    total: (record?.total || 0) + score,
    best: Math.max(record?.best ?? 0, score),
    worst: isWorst ? score : record.worst,
    worstSound: isWorst ? weakest?.phoneme || null : record.worstSound,
    passed: Boolean(record?.passed) || passed,
  };
}

export const SKIPPED = { attempts: 0, total: 0, best: null, worst: null, worstSound: null, passed: false };

// The average covers every attempt, not just the best ones, so retries count honestly.
export function summarize(words, records) {
  const tried = words.filter((word) => records[word.id]?.attempts > 0);
  const attempts = tried.reduce((sum, word) => sum + records[word.id].attempts, 0);
  const total = tried.reduce((sum, word) => sum + records[word.id].total, 0);
  const hardest = tried.length
    ? tried.reduce((low, word) => (records[word.id].worst < records[low.id].worst ? word : low))
    : null;
  return {
    attempts,
    passed: tried.filter((word) => records[word.id].passed).length,
    average: attempts ? Math.floor(total / attempts) : null,
    hardest,
  };
}
