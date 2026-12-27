import { getSpeechToken } from "./api";
import { AppError } from "./errors";
import { recordWord, toWav } from "./recorder";
import { isSameWord, markWrongWord, needsWordCheck } from "./wordCheck";

const SCORING_TIMEOUT_MS = 15000;
// Below this volume (0 to 1) the microphone is close to silent, so the fix is the mic, not the speaker.
const QUIET_PEAK = 0.002;

let cachedToken = null; // { token, region, expiresAt }
let tokenRequest = null; // shared, so two callers never ask twice

async function getToken() {
  if (cachedToken && cachedToken.expiresAt > Date.now()) return cachedToken;
  tokenRequest ||= getSpeechToken(cachedToken?.rejected === true)
    .then(({ token, region, expiresIn }) => {
      cachedToken = { token, region, expiresAt: Date.now() + expiresIn * 1000 };
      return cachedToken;
    })
    .finally(() => {
      tokenRequest = null;
    });
  return tokenRequest;
}

const loadSdk = () => import("microsoft-cognitiveservices-speech-sdk");

// Does the slow setup before the learner taps the mic: wakes the server, gets a token and loads the
// speech code. Safe to call often. Any failure is ignored here and reported by the real attempt.
export function warmUp() {
  loadSdk().catch(() => {});
  getToken().catch(() => {});
}

async function openMicrophone() {
  if (!navigator.mediaDevices?.getUserMedia) throw new AppError("mic_unsupported");
  try {
    return await navigator.mediaDevices.getUserMedia({
      // The browser's own audio filters take about a second to settle. Until then, room noise can
      // look like a word and end the recording early, so they stay off. recorder.js evens out the volume.
      audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
  } catch (error) {
    if (error.name === "NotAllowedError" || error.name === "SecurityError") throw new AppError("mic_denied");
    if (error.name === "NotReadableError") throw new AppError("mic_busy");
    throw new AppError("mic_missing");
  }
}

// Turns Azure's JSON into the small shape the app uses. Nothing is filled in if Azure left it out.
export function readAssessment(json) {
  const best = json?.NBest?.[0];
  const score = best?.PronunciationAssessment?.AccuracyScore;
  if (typeof score !== "number") return null;

  const words = best.Words || [];
  const phonemes = words.flatMap((word) =>
    (word.Phonemes || [])
      .filter((item) => item.Phoneme)
      .map((item) => {
        const closest = item.PronunciationAssessment?.NBestPhonemes?.[0]?.Phoneme;
        return {
          phoneme: item.Phoneme,
          score: item.PronunciationAssessment?.AccuracyScore ?? null,
          heardAs: closest && closest !== item.Phoneme ? closest : null,
        };
      })
  );
  const errorType = words.map((word) => word.PronunciationAssessment?.ErrorType).find((type) => type && type !== "None");
  return {
    score,
    feedback: { errorType: errorType || null, heardText: json.DisplayText || null, phonemes: phonemes.slice(0, 40) },
  };
}

function cancellationError(sdk, details) {
  const codes = sdk.CancellationErrorCode;
  // Browsers hide why a connection was refused, so a bad token can look like a network failure.
  // Dropping the token in both cases means the next try always starts with a fresh one.
  if ([codes.AuthenticationFailure, codes.ConnectionFailure].includes(details.ErrorCode)) {
    cachedToken = { rejected: true, expiresAt: 0 };
  }
  if (details.ErrorCode === codes.AuthenticationFailure) {
    return new AppError("token_expired", details.errorDetails);
  }
  if ([codes.TooManyRequests, codes.Forbidden].includes(details.ErrorCode) || /quota|429/i.test(details.errorDetails || "")) {
    return new AppError("speech_quota", details.errorDetails);
  }
  if (details.ErrorCode === codes.ConnectionFailure) return new AppError("speech_connection", details.errorDetails);
  if (details.ErrorCode === codes.ServiceTimeout) return new AppError("timeout", details.errorDetails);
  return new AppError("speech_error", details.errorDetails);
}

// Sends one finished recording to Azure and returns its answer as JSON, or null if it heard no word.
// With expectedWord it scores the pronunciation. Without, it just says which word it hears.
async function askAzure(sdk, { token, region }, pcm, keep, expectedWord) {
  const speechConfig = sdk.SpeechConfig.fromAuthorizationToken(token, region);
  speechConfig.speechRecognitionLanguage = "en-US";
  speechConfig.outputFormat = sdk.OutputFormat.Detailed;

  const audio = sdk.AudioInputStream.createPushStream(sdk.AudioStreamFormat.getWaveFormatPCM(16000, 16, 1));
  audio.write(pcm.buffer);
  audio.close();
  const recognizer = new sdk.SpeechRecognizer(speechConfig, sdk.AudioConfig.fromStreamInput(audio));
  keep(recognizer);

  if (expectedWord) {
    sdk.PronunciationAssessmentConfig.fromJSON(
      JSON.stringify({
        referenceText: expectedWord,
        gradingSystem: "HundredMark",
        granularity: "Phoneme",
        phonemeAlphabet: "IPA",
        nBestPhonemeCount: 3,
      })
    ).applyTo(recognizer);
  }

  const answer = await new Promise((resolve, reject) => {
    setTimeout(() => reject(new AppError("timeout")), SCORING_TIMEOUT_MS);
    recognizer.recognizeOnceAsync(resolve, (message) => reject(new AppError("speech_error", String(message))));
  });
  recognizer.close(); // The free plan allows one open request at a time.

  if (answer.reason === sdk.ResultReason.Canceled) {
    const details = sdk.CancellationDetails.fromResult(answer);
    if (details.reason === sdk.CancellationReason.EndOfStream) return null;
    throw cancellationError(sdk, details);
  }
  if (answer.reason !== sdk.ResultReason.RecognizedSpeech) return null;
  return JSON.parse(answer.properties.getProperty(sdk.PropertyId.SpeechServiceResponse_JsonResult) || "{}");
}

// Records one word and scores it with Azure. Call it directly from a tap so phones allow audio.
// Returns { result: Promise, finish(), cancel() }. finish() ends the recording early and scores it.
export function startAssessment({ word, threshold, onListening, onProcessing, onLevel, onRecording }) {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  const context = AudioContextClass ? new AudioContextClass() : null;
  let stream, recognizer, rejectRun;
  let finishRecording = () => {};
  let finished = false;

  const closeMicrophone = () => {
    stream?.getTracks().forEach((track) => track.stop());
    if (context && context.state !== "closed") context.close().catch(() => {});
  };
  const cleanUp = () => {
    if (finished) return;
    finished = true;
    finishRecording();
    closeMicrophone();
    try {
      recognizer?.close();
    } catch {
      // Already closed by the SDK.
    }
  };

  const run = async () => {
    if (!context?.audioWorklet) throw new AppError("mic_unsupported");
    stream = await openMicrophone();
    if (finished) {
      closeMicrophone();
      return null;
    }
    // Get everything ready for scoring while the learner is speaking.
    const ready = Promise.all([
      loadSdk().catch(() => {
        throw new AppError("network");
      }),
      getToken(),
    ]);
    ready.catch(() => {}); // Reported below, when it is awaited.

    const { pcm, peak, hasWord } = await recordWord({
      context,
      stream,
      onStart: () => !finished && onListening(),
      onVolume: (volume) => onLevel(Math.min(1, volume * 7)),
      onFinishReady: (stop) => {
        finishRecording = stop;
      },
    });
    const micName = stream.getAudioTracks()[0]?.label;
    closeMicrophone();
    if (finished) return null;
    onProcessing();
    if (pcm) onRecording(toWav(pcm));
    if (!pcm || peak < QUIET_PEAK) throw new AppError("mic_quiet", micName);
    if (!hasWord) throw new AppError("no_speech", micName);

    const [sdk, access] = await ready;
    if (finished) return null;
    const keep = (created) => {
      recognizer = created;
    };
    const assessment = readAssessment(await askAzure(sdk, access, pcm, keep, word));
    if (!assessment) throw new AppError("no_speech", micName);

    // Rhymes can score well, so check that this really was the expected word.
    if (!finished && needsWordCheck(assessment.feedback.phonemes)) {
      const heard = (await askAzure(sdk, access, pcm, keep))?.NBest?.[0]?.Lexical || "";
      if (!isSameWord(heard, word)) return markWrongWord(assessment, heard, threshold);
    }
    return assessment;
  };

  const result = new Promise((resolve, reject) => {
    rejectRun = reject;
    run().then(resolve, reject);
  }).finally(cleanUp);

  return {
    result,
    finish: () => finishRecording(),
    cancel: () => {
      rejectRun(new AppError("cancelled"));
      cleanUp();
    },
  };
}
