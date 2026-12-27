"use client";

import Link from "next/link";
import { usePractice } from "@/lib/usePractice";
import { formatClock, practiceUrl } from "@/lib/sessions";
import Dock from "./Dock";
import Result from "./Result";
import SessionList from "./SessionList";
import Summary from "./Summary";
import VoiceWord from "./VoiceWord";
import styles from "./Practice.module.css";

export default function Practice({ level, sample, seconds }) {
  const practice = usePractice(level.id, sample, seconds);
  const { bank, loadError, load, index, word, finished, phase, result, error, records, playing, notice, levelRef, timeLimit, remaining } = practice;

  if (loadError) {
    return (
      <Message title={loadError.title} body={loadError.body}>
        <button className="button button-primary" onClick={load}>Try again</button>
        <Link className="button" href="/">Back to start</Link>
      </Message>
    );
  }
  if (!bank) {
    return (
      <main className={styles.message} aria-busy="true">
        <p className={styles.loading}>Getting your words<span aria-hidden="true" className={styles.dots}><i /><i /><i /></span></p>
      </main>
    );
  }
  if (!bank.speechConfigured && !sample) {
    return (
      <Message title="Speech scoring isn't connected yet" body="The server has no Azure Speech key, so attempts can't be scored. You can still look around using made-up sample scores.">
        <a className="button button-primary" href={practiceUrl({ level: level.id, seconds, sample: true })}>Preview with sample scores</a>
        <Link className="button" href="/">Back to start</Link>
      </Message>
    );
  }

  return (
    <div className={styles.screen} data-listening={phase === "listening"}>
      <div className={styles.flood} aria-hidden="true" />
      {sample && (
        <p className={styles.sampleBar}>Sample mode: these scores are made up and nothing is saved. <a href={practiceUrl({ level: level.id, seconds })}>Use real scoring</a></p>
      )}

      <header className={styles.top}>
        <Link href="/" className={styles.brand}>WordWise</Link>
        <span>{level.name}</span>
        {!finished && !timeLimit && <span className={styles.count}>Word {index + 1} of {bank.words.length}</span>}
        {!finished && timeLimit > 0 && (
          <span className={styles.clock} role="timer" aria-label={`${remaining} seconds left`} data-low={remaining <= 10}>{formatClock(remaining)}</span>
        )}
      </header>
      {timeLimit > 0 ? (
        <div className={styles.timeTrack} aria-hidden="true">
          <i data-low={remaining <= 10} style={{ transform: `scaleX(${finished ? 0 : remaining / timeLimit})` }} />
        </div>
      ) : (
        <div className={styles.track} aria-hidden="true">
          {bank.words.map((item, i) => (
            <i key={item.id} data-state={records[item.id]?.passed ? "passed" : i < index ? "done" : i === index ? "current" : "todo"} />
          ))}
        </div>
      )}

      {finished ? (
        <Summary
          words={timeLimit ? bank.words.filter((item) => records[item.id]) : bank.words}
          records={records}
          sample={sample}
          timeLimit={timeLimit}
          timeLeft={remaining}
          threshold={bank.passThreshold}
          onGoAgain={practice.goAgain}
          onPracticeWords={practice.practiceWords}
        />
      ) : (
        <div className={styles.body}>
          <main className={styles.stage}>
            <div className={styles.entry} key={word.id}>
              <VoiceWord text={word.word} levelRef={levelRef} listening={phase === "listening"} playing={playing} />
              <p className={styles.sounds}>
                {word.ipa && <span className={styles.ipa} lang="en-fonipa">/{word.ipa}/</span>}
                {word.pronunciationHint && <span>{word.pronunciationHint}</span>}
              </p>

              {phase === "error" ? (
                <div role="alert" className={styles.problem}>
                  <h2>{error.title}</h2>
                  <p>{error.body}</p>
                </div>
              ) : result ? (
                <Result key={records[word.id]?.attempts} word={word.word} result={result} threshold={bank.passThreshold} sample={sample} faded={phase !== "result"} />
              ) : (
                <div className={styles.meaning}>
                  <p>{word.meaning}</p>
                  <p className={styles.example}>{word.exampleSentence}</p>
                </div>
              )}
              {practice.recording && (phase === "result" || phase === "error") && (
                <button className={`text-button ${styles.replay}`} onClick={practice.hearMyself}>Hear your recording</button>
              )}
            </div>
            <Dock
              word={word.word}
              phase={phase}
              result={result}
              playing={playing}
              notice={notice}
              timed={timeLimit > 0}
              started={practice.started}
              isLast={index === bank.words.length - 1}
              onListen={practice.listen}
              onRecord={practice.record}
              onNext={practice.next}
            />
          </main>
          <SessionList
            words={timeLimit ? bank.words.slice(0, index + 1).reverse().slice(0, 8) : bank.words}
            records={records}
            currentId={word.id}
          />
        </div>
      )}
    </div>
  );
}

function Message({ title, body, children }) {
  return (
    <main className={styles.message}>
      <h1>{title}</h1>
      <p>{body}</p>
      <div className={styles.messageActions}>{children}</div>
    </main>
  );
}
