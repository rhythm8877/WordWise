"use client";

import { useEffect, useState } from "react";
import { weakestSound } from "@/lib/wordCheck";
import { CheckIcon } from "./Icons";
import styles from "./Result.module.css";

function useCountUp(target) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setValue(target);
      return;
    }
    const startedAt = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const t = Math.min(1, Math.max(0, (now - startedAt) / 700));
      setValue(Math.round(target * (1 - (1 - t) ** 4)));
      if (t < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return value;
}

function verdict({ passed, feedback }, word) {
  if (passed) return "You passed";
  if (feedback.errorType !== "WrongWord") return "Not quite yet";
  return feedback.heardText ? `We heard “${feedback.heardText}”` : `That didn't sound like “${word}”`;
}

// Says only what Azure returned. With no sound-level detail, the advice stays general.
function advice({ passed, feedback }, threshold, word) {
  if (feedback.errorType === "WrongWord") {
    const sound = weakestSound(feedback.phonemes);
    const detail = sound ? ` The /${sound.phoneme}/ sound didn't match, so it sets your score.` : "";
    return `The word is “${word}”.${detail}`;
  }
  const weakest = weakestSound(feedback.phonemes);
  if (!weakest || weakest.score >= threshold) {
    return passed ? "Every part of the word came through." : "Listen to the example once more and say the whole word slowly.";
  }
  const heard = weakest.heardAs ? ` It sounded closer to /${weakest.heardAs}/.` : "";
  return `${passed ? "Your weakest sound was" : "Work on"} /${weakest.phoneme}/, which scored ${Math.round(weakest.score)}.${heard}`;
}

export default function Result({ word, result, threshold, sample, faded }) {
  // Round down, so 79.6 never reads as a passing 80.
  const score = Math.floor(result.score);
  const shown = useCountUp(score);
  const { phonemes } = result.feedback;

  return (
    <section className={styles.result} data-faded={faded} aria-label="Your result">
      <div className={styles.headline}>
        <p className={styles.score}>
          <span className="sr-only">{sample ? "Sample score " : "Score "}{score} out of 100.</span>
          <span aria-hidden="true">{shown}<small>/100</small></span>
        </p>
        <div>
          <p className={styles.verdict} data-passed={result.passed}>
            {result.passed && <CheckIcon />}
            {verdict(result, word)}{sample && " (sample)"}
          </p>
          <p className={styles.advice}>{advice(result, threshold, word)}{!result.passed && result.feedback.errorType !== "WrongWord" && ` You need ${threshold} to pass.`}</p>
        </div>
      </div>

      {phonemes.length > 0 && (
        <ol className={styles.sounds} aria-label="Score for each sound">
          {phonemes.map((item, i) => (
            <li key={i} style={{ "--i": i, "--score": (item.score ?? 0) / 100 }} data-weak={item.score !== null && item.score < threshold}>
              <span className={styles.value}>{item.score === null ? "–" : Math.floor(item.score)}</span>
              <span className={styles.bar} aria-hidden="true"><i /></span>
              <span className={styles.phoneme} lang="en-fonipa">{item.phoneme}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
