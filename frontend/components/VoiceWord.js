"use client";

import { useEffect, useRef } from "react";
import styles from "./VoiceWord.module.css";

const DELAY = 4; // frames of delay between one letter and the next

// The word itself is the volume meter: each letter gets heavier as the voice gets louder,
// and the change travels from the first letter to the last.
export default function VoiceWord({ text, levelRef, listening = false, playing = false, as: Tag = "h1" }) {
  const lettersRef = useRef([]);

  useEffect(() => {
    if (!listening || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const letters = lettersRef.current.slice(0, text.length);
    const history = new Array(text.length * DELAY).fill(0);
    let smooth = 0;
    let frame;
    const tick = () => {
      smooth += (levelRef.current - smooth) * 0.35;
      history.unshift(smooth);
      history.pop();
      letters.forEach((letter, i) => {
        letter.style.fontWeight = Math.round(280 + history[i * DELAY] * 620);
      });
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelAnimationFrame(frame);
      letters.forEach((letter) => {
        if (letter) letter.style.fontWeight = "";
      });
    };
  }, [listening, text, levelRef]);

  return (
    <div className={styles.frame} style={{ "--letters": text.length }}>
      <Tag className={styles.word} data-listening={listening} data-playing={playing}>
        <span className="sr-only">{text}</span>
        <span aria-hidden="true" className={styles.letters}>
          {[...text].map((letter, i) => (
            <span key={i} className={styles.slot} style={{ "--i": i }}>
              <span className={styles.letter} ref={(node) => { lettersRef.current[i] = node; }}>{letter}</span>
            </span>
          ))}
        </span>
      </Tag>
    </div>
  );
}
