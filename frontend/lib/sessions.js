export const WORDS_PER_PRACTICE = 7;

// seconds: 0 means no clock.
export const SESSIONS = [
  { seconds: 0, name: `${WORDS_PER_PRACTICE} words`, about: "Random words at your own pace, with no clock." },
  { seconds: 60, name: "1 min", about: "Pass as many random words as you can in 1 minute." },
  { seconds: 120, name: "2 min", about: "Pass as many random words as you can in 2 minutes." },
  { seconds: 180, name: "3 min", about: "Pass as many random words as you can in 3 minutes." },
];

export const findSeconds = (value) => SESSIONS.find((item) => String(item.seconds) === value)?.seconds || 0;

export function practiceUrl({ level, seconds, sample }) {
  const query = new URLSearchParams({ level });
  if (seconds) query.set("time", seconds);
  if (sample) query.set("sample", "1");
  return `/practice?${query}`;
}

export const formatClock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
