"use client";

import Link from "next/link";
import { formatClock } from "@/lib/sessions";
import { summarize } from "@/lib/stats";
import { wordStatus } from "./SessionList";
import styles from "./Summary.module.css";

function headline({ passed, attempts, total, timeLimit, timeLeft }) {
  if (timeLimit && timeLeft > 0) return `You ran out of words with ${formatClock(timeLeft)} left. ${passed} right.`;
  if (timeLimit) {
    const length = `${timeLimit / 60} ${timeLimit === 60 ? "minute" : "minutes"}`;
    if (!attempts) return "Time's up. No words scored.";
    return `${passed} ${passed === 1 ? "word" : "words"} right in ${length}.`;
  }
  if (passed === total) return "Every word passed.";
  return passed === 0 ? "None passed this time." : `You passed ${passed} of ${total}.`;
}

export default function Summary({ words, records, sample, timeLimit, timeLeft, threshold, onGoAgain, onPracticeWords }) {
  const { passed, attempts, average, hardest } = summarize(words, records);
  const missed = words.filter((word) => !records[word.id]?.passed);
  const worst = hardest && records[hardest.id];

  return (
    <main className={styles.summary}>
      <h1>{headline({ passed, attempts, total: words.length, timeLimit, timeLeft })}</h1>
      {sample && <p>These are sample scores, not a real result.</p>}

      {attempts > 0 && (
        <dl className={styles.stats}>
          <div>
            <dt>Average score</dt>
            <dd>{average}<small>/100</small></dd>
            <dd className={styles.detail}>across {attempts} {attempts === 1 ? "attempt" : "attempts"}</dd>
          </div>
          <div>
            <dt>{worst.worst < threshold ? "Hardest word" : "Lowest score"}</dt>
            <dd>{hardest.word}</dd>
            <dd className={styles.detail}>
              scored {Math.floor(worst.worst)}
              {worst.worstSound && <>, weakest sound <span className={styles.sound} lang="en-fonipa">/{worst.worstSound}/</span></>}
            </dd>
          </div>
        </dl>
      )}

      <ul>
        {words.map((word, i) => (
          <li key={word.id} style={{ "--i": Math.min(i, 12) }} data-passed={Boolean(records[word.id]?.passed)}>
            <span className={styles.word}>{word.word}</span>
            <span className={styles.ipa} lang="en-fonipa">/{word.ipa}/</span>
            <span className={styles.status}>{wordStatus(records[word.id])}</span>
          </li>
        ))}
      </ul>
      <div className={styles.actions}>
        <button className="button button-primary" onClick={onGoAgain}>Go again with new words</button>
        {missed.length > 0 && (
          <button className="button" onClick={() => onPracticeWords(missed)}>
            Practice the {missed.length === 1 ? "one" : missed.length} you missed
          </button>
        )}
        <Link className="button" href="/">Change session</Link>
      </div>
    </main>
  );
}
