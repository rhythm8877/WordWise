import { DoneIcon, MicIcon, NextIcon, SpeakerIcon, StopIcon } from "./Icons";
import styles from "./Dock.module.css";

function statusText({ word, phase, result, playing, timed, started }) {
  if (phase === "starting") return "Opening your microphone…";
  if (phase === "listening") return `Say “${word}” now`;
  if (phase === "processing") return "Scoring your attempt…";
  if (phase === "error") return "Tap the mic to try again";
  if (playing) return "Listen closely…";
  if (timed && result?.passed) return "Passed. Next word coming up";
  if (timed && result) return "Try again, or skip to a new word";
  if (timed && !started) return "The clock starts when you tap the mic";
  if (result?.passed) return "Go on, or say it again to beat your score";
  if (result) return "Listen again, then have another go";
  return "Listen, then tap the mic and say it";
}

export default function Dock({ word, phase, result, playing, notice, timed, started, isLast, onListen, onRecord, onNext }) {
  const busy = phase === "starting" || phase === "listening" || phase === "processing";
  const passed = Boolean(result?.passed);
  const micLabel = phase === "listening" ? "Done" : busy ? "Cancel" : result || phase === "error" ? "Try again" : "Speak";
  const nextLabel = passed ? (isLast ? "Finish" : "Next word") : "Skip";

  return (
    <div className={styles.dock}>
      <p className={styles.status} role="status">{statusText({ word, phase, result, playing, timed, started })}</p>
      <div className={styles.controls}>
        <button className={styles.side} onClick={onListen} disabled={busy || playing}>
          <span className={styles.round}><SpeakerIcon /></span>Listen
        </button>
        <button className={styles.mic} onClick={onRecord} data-phase={phase}>
          <span className={styles.round}>{phase === "listening" ? <DoneIcon /> : busy ? <StopIcon /> : <MicIcon />}</span>{micLabel}
        </button>
        <button className={styles.side} onClick={onNext} disabled={busy} data-primary={passed}>
          <span className={styles.round}><NextIcon /></span>{nextLabel}
        </button>
      </div>
      <p className={styles.notice} role="status">{notice}</p>
    </div>
  );
}
