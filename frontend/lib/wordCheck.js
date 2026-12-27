// Azure's pronunciation score answers "how close was this to the word we expected?". A rhyme such as
// "mouse" is close to "house", so it can score above the pass mark. This file decides whether the
// learner really said the word. A word is only called wrong when two things agree:
//   1. at least one sound clearly didn't match, and
//   2. asked with no hints, Azure doesn't hear the expected word.
// The limits were chosen by testing right words and rhymes in US and Indian English voices.

const SOUND_FLOOR = 75;
// Many accents soften a final "-er", as in "mother", so that one sound gets more room.
const FINAL_ER_FLOOR = 50;
// Different spellings of the same sounds. Azure may write down either one.
const SOUNDS_THE_SAME = { flower: "flour", weather: "whether", bread: "bred", heart: "hart", muscle: "mussel" };
const FILLERS = new Set(["uh", "um", "a", "the"]);

export function weakestSound(phonemes) {
  const scored = phonemes.filter((item) => item.score !== null);
  return scored.length ? scored.reduce((low, item) => (item.score < low.score ? item : low)) : null;
}

// True when a sound is weak enough that this might be another word. Clear attempts, and words that
// sound the same such as "flower" and "flour", never need the second question.
export function needsWordCheck(phonemes) {
  if (!weakestSound(phonemes)) return true;
  return phonemes.some((item, i) => {
    const isFinalEr = i > 0 && i === phonemes.length - 1 && item.phoneme === "ɚ";
    return item.score !== null && item.score < (isFinalEr ? FINAL_ER_FLOOR : SOUND_FLOOR);
  });
}

export function isSameWord(heard, expected) {
  const words = heard.toLowerCase().replace(/[^a-z' ]/g, " ").split(/\s+/).filter((word) => word && !FILLERS.has(word));
  const targets = [expected.toLowerCase(), SOUNDS_THE_SAME[expected.toLowerCase()]];
  return words.length > 0 && (words.every((word) => targets.includes(word)) || targets.includes(words.join("")));
}

// A wrong word scores what its weakest sound scored, and always less than the pass mark.
// That way a rhyme can't pass, and can't lift the average either.
export function markWrongWord(assessment, heard, threshold) {
  const weakest = weakestSound(assessment.feedback.phonemes);
  return {
    score: Math.max(0, Math.min(assessment.score, weakest?.score ?? 0, threshold - 1)),
    feedback: { ...assessment.feedback, errorType: "WrongWord", heardText: heard || null },
  };
}
