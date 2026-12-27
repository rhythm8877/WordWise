// Picks random words for a session, saving the ones you saw most recently for last.
const KEEP = 20;
const key = (level) => `wordwise-seen-${level}`;

function getSeen(level) {
  try {
    return JSON.parse(localStorage.getItem(key(level))) || [];
  } catch {
    return [];
  }
}

export function markSeen(level, wordId) {
  try {
    const seen = getSeen(level).filter((id) => id !== wordId);
    localStorage.setItem(key(level), JSON.stringify([...seen, wordId].slice(-KEEP)));
  } catch {
    // Storage can be blocked. Words are still random, they may just repeat sooner.
  }
}

function shuffle(items) {
  const mixed = [...items];
  for (let i = mixed.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [mixed[i], mixed[j]] = [mixed[j], mixed[i]];
  }
  return mixed;
}

export function drawWords(words, level, count = words.length) {
  const seen = getSeen(level);
  // indexOf is -1 for words not seen lately, so they come first, in random order.
  return shuffle(words).sort((a, b) => seen.indexOf(a.id) - seen.indexOf(b.id)).slice(0, count);
}
