"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getWords, saveAttempt } from "./api";
import { startAssessment, warmUp } from "./assess";
import { drawWords, markSeen } from "./draw";
import { describeError } from "./errors";
import { playExample, playRecording, stopExample } from "./playback";
import { startSampleAssessment } from "./sample";
import { getSessionId } from "./session";
import { WORDS_PER_PRACTICE } from "./sessions";
import { addAttempt, SKIPPED } from "./stats";

const SHOW_RESULT_MS = 1400; // how long a timed session shows a pass before moving on

// Everything the practice screen knows and can do.
// phase: "ready" | "starting" | "listening" | "processing" | "result" | "error"
// seconds: 0 for a normal session, or the length of a timed one.
export function usePractice(level, sample, seconds) {
  const [bank, setBank] = useState(null); // { all, words, passThreshold, speechConfigured }
  const [timeLimit, setTimeLimit] = useState(seconds);
  const [remaining, setRemaining] = useState(seconds); // whole seconds, for display
  const [started, setStarted] = useState(false);
  const [timeUp, setTimeUp] = useState(false);
  const clockRef = useRef(seconds * 1000); // exact milliseconds left
  const [loadError, setLoadError] = useState(null);
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState("ready");
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [records, setRecords] = useState({}); // wordId -> see stats.js
  const [playing, setPlaying] = useState(false);
  const [notice, setNotice] = useState(null);
  const [recording, setRecording] = useState(null); // the last attempt as audio, kept in this tab only

  const levelRef = useRef(0); // microphone volume, read by the moving letters
  const runRef = useRef(null);
  const wordRef = useRef(null);

  const word = bank?.words[index] || null;
  const finished = Boolean(bank) && (timeUp || index >= bank.words.length);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const data = await getWords(level);
      const words = drawWords(data.words, level, seconds ? undefined : WORDS_PER_PRACTICE);
      setBank({ ...data, all: data.words, words });
    } catch (cause) {
      setLoadError(describeError(cause));
    }
  }, [level, sample, seconds]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    wordRef.current = word?.id;
    if (word) markSeen(level, word.id);
    // Renews the token between words if it has run out.
    if (word && !sample && bank.speechConfigured) warmUp();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [word, level]);

  // The clock only runs while it's the learner's turn. It waits while the microphone opens,
  // while Azure scores, and while a pass is on screen.
  const clockRuns =
    timeLimit > 0 && started && !finished &&
    (phase === "ready" || phase === "listening" || phase === "error" || (phase === "result" && !result.passed));

  useEffect(() => {
    if (!clockRuns) return;
    let last = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      clockRef.current = Math.max(0, clockRef.current - (now - last));
      last = now;
      setRemaining(Math.ceil(clockRef.current / 1000));
    }, 100);
    return () => clearInterval(timer);
  }, [clockRuns]);

  useEffect(
    () => () => {
      runRef.current?.cancel();
      stopExample();
    },
    []
  );

  const listen = async () => {
    setNotice(null);
    setPlaying(true);
    const wordId = word.id;
    const source = await playExample(word, bank.speechConfigured);
    if (wordRef.current !== wordId) return;
    setPlaying(false);
    if (source === "unavailable") setNotice("This browser has no US English voice, so the example can't play here.");
    if (source === "browser") setNotice("Played with your browser's own US English voice.");
  };

  const hearMyself = async () => {
    setNotice(null);
    if (!(await playRecording(recording))) setNotice("Your recording couldn't be played.");
  };

  const record = async () => {
    if (runRef.current) {
      if (phase === "listening") runRef.current.finish();
      else runRef.current.cancel();
      return;
    }
    stopExample();
    setPlaying(false);
    setNotice(null);
    setError(null);
    setRecording(null);
    setStarted(true);
    setPhase("starting");

    const current = word;
    const start = sample ? startSampleAssessment : startAssessment;
    const run = start({
      word: current.word,
      threshold: bank.passThreshold,
      ipa: current.ipa,
      attempt: (records[current.id]?.attempts || 0) + 1,
      onListening: () => setPhase("listening"),
      onProcessing: () => setPhase("processing"),
      onRecording: setRecording,
      onLevel: (value) => {
        levelRef.current = value;
      },
    });
    runRef.current = run;

    try {
      const { score, feedback } = await run.result;
      const passed = score >= bank.passThreshold;
      setResult({ score, passed, feedback });
      setPhase("result");
      setRecords((all) => ({ ...all, [current.id]: addAttempt(all[current.id], { score, passed, feedback }) }));
      if (!sample) {
        saveAttempt({ sessionId: getSessionId(), wordId: current.id, score, feedback }).catch(() => {
          setNotice("Your score is real, but it couldn't be saved to your progress.");
        });
      }
    } catch (cause) {
      if (cause.code === "cancelled") {
        setPhase(result ? "result" : "ready");
      } else {
        setError(describeError(cause));
        setPhase("error");
      }
    } finally {
      levelRef.current = 0;
      runRef.current = null;
    }
  };

  const goTo = (nextIndex) => {
    stopExample();
    setPlaying(false);
    setNotice(null);
    setError(null);
    setResult(null);
    setRecording(null);
    setPhase("ready");
    setIndex(nextIndex);
  };

  const next = () => {
    setRecords((all) => (all[word.id] ? all : { ...all, [word.id]: SKIPPED }));
    goTo(index + 1);
  };

  const endSession = () => {
    stopExample();
    setPlaying(false);
    setTimeUp(true);
  };

  // A timed session moves on by itself after a pass. When time runs out, an attempt that has
  // already begun still counts, and its result is shown before the session ends.
  useEffect(() => {
    if (!timeLimit || finished) return;
    const outOfTime = started && remaining === 0;
    if (phase === "result" && (result.passed || outOfTime)) {
      const timer = setTimeout(outOfTime ? endSession : next, SHOW_RESULT_MS);
      return () => clearTimeout(timer);
    }
    if (outOfTime && (phase === "ready" || phase === "error")) endSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, result, remaining, started, timeLimit, finished]);

  const begin = (words, limit) => {
    setBank((old) => ({ ...old, words }));
    setRecords({});
    setTimeLimit(limit);
    setRemaining(limit);
    clockRef.current = limit * 1000;
    setStarted(false);
    setTimeUp(false);
    goTo(0);
  };
  const goAgain = () => begin(drawWords(bank.all, level, timeLimit ? undefined : WORDS_PER_PRACTICE), timeLimit);
  const practiceWords = (words) => begin(words, 0);

  return {
    bank, loadError, load, index, word, finished, phase, result, error, records, playing, notice, levelRef,
    recording, hearMyself, listen, record, next, goAgain, practiceWords,
    timeLimit, remaining, started,
  };
}
