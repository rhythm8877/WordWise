"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getProgress, resetProgress } from "@/lib/api";
import { warmUp } from "@/lib/assess";
import { LEVELS } from "@/lib/levels";
import { getSessionId } from "@/lib/session";
import { practiceUrl, SESSIONS } from "@/lib/sessions";
import VoiceWord from "./VoiceWord";
import styles from "./Home.module.css";

export default function Home() {
  const [level, setLevel] = useState("beginner");
  const [seconds, setSeconds] = useState(0);
  const [progress, setProgress] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [resetNote, setResetNote] = useState("");

  useEffect(() => {
    // Progress is a bonus on this screen: if it can't load, practice still works.
    getProgress(getSessionId()).then(setProgress, () => {});
    warmUp();
  }, []);

  const reset = async () => {
    try {
      await resetProgress(getSessionId());
      setProgress(null);
      setResetNote("Progress erased.");
    } catch {
      setResetNote("Your progress couldn't be erased. Try again in a moment.");
    }
    setConfirming(false);
  };

  return (
    <main className={styles.home}>
      <header className={styles.banner}>
        <VoiceWord text="WordWise" />
        <p className={styles.line}>Practice American English pronunciation, one word at a time.</p>
      </header>

      <div className={styles.setup}>
        <fieldset className={styles.levels}>
          <legend>Choose your level</legend>
          {LEVELS.map((item) => (
            <label key={item.id} className={styles.level}>
              <input type="radio" name="level" value={item.id} checked={level === item.id} onChange={() => setLevel(item.id)} />
              <span className={styles.levelName}>{item.name}</span>
              <span className={styles.sample}>{item.sample}</span>
            </label>
          ))}
        </fieldset>

        <div className={styles.go}>
          <fieldset className={styles.sessions}>
            <legend>Choose a session</legend>
            <div className={styles.options}>
              {SESSIONS.map((item) => (
                <label key={item.seconds} className={styles.option}>
                  <input className="sr-only" type="radio" name="session" checked={seconds === item.seconds} onChange={() => setSeconds(item.seconds)} />
                  <span>{item.name}</span>
                </label>
              ))}
            </div>
            <p className={styles.about}>{SESSIONS.find((item) => item.seconds === seconds).about}</p>
          </fieldset>
          <Link className="button button-primary button-large" href={practiceUrl({ level, seconds })}>Start practice</Link>
          <p className={styles.note}>Uses your microphone. Your audio goes to Microsoft Azure for scoring, and WordWise doesn&apos;t keep recordings.</p>

          {progress?.attempts > 0 && (
            <div className={styles.progress}>
              <p>
                <strong>{progress.wordsPassed} of {progress.totalWords}</strong> words passed so far, in {progress.attempts}{" "}
                {progress.attempts === 1 ? "attempt" : "attempts"}.
              </p>
              {confirming ? (
                <p className={styles.confirm}>
                  Erase all of it?
                  <button className="text-button" onClick={reset}>Yes, erase</button>
                  <button className="text-button" onClick={() => setConfirming(false)}>Keep it</button>
                </p>
              ) : (
                <button className="text-button" onClick={() => setConfirming(true)}>Reset progress</button>
              )}
            </div>
          )}
          <p role="status" className={styles.note}>{resetNote}</p>
        </div>
      </div>
    </main>
  );
}
