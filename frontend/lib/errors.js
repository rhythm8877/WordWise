// Every failure in the app is an AppError with a code. The words shown to the learner live here.
const MESSAGES = {
  mic_denied: ["Your microphone is blocked", "Allow the microphone for this site in your browser's address bar, then try again."],
  mic_missing: ["No microphone found", "Plug in or switch on a microphone, then try again."],
  mic_busy: ["Your microphone is in use", "Close any other app that is using it, then try again."],
  mic_unsupported: ["This browser can't record", "Open this page over HTTPS in a current version of Chrome, Safari, Edge or Firefox."],
  no_speech: ["We heard sound, but no clear word", "Play back your recording to check it. If it sounds cut off or faint, try again when the screen turns yellow."],
  mic_quiet: ["Your microphone is almost silent", "Turn up the input volume in your computer's sound settings, or move closer, then try again."],
  timeout: ["That took too long", "The speech service didn't answer. Check your connection and try again."],
  network: ["Can't reach WordWise", "Check your internet connection, then try again."],
  speech_connection: ["Couldn't connect to speech scoring", "Your connection may have dropped, or someone else is being scored right now. Wait a few seconds and try again."],
  token_expired: ["Your speech session expired", "We've cleared it. Try again to start a new one."],
  speech_quota: ["Speech scoring is busy", "The free plan scores one person at a time and has a monthly limit. Wait a few seconds and try again."],
  speech_not_configured: ["Speech scoring isn't connected yet", "The server has no Azure Speech key, so attempts can't be scored."],
  speech_auth_failed: ["Speech scoring isn't available", "Azure rejected the server's key or region. The site owner needs to check them."],
  speech_error: ["Your attempt couldn't be scored", "The speech service had a problem. Try again in a moment."],
};
MESSAGES.speech_unreachable = MESSAGES.speech_error;

export class AppError extends Error {
  constructor(code, detail) {
    super(detail || code);
    this.code = code;
  }
}

export function describeError(error) {
  const [title, body] = MESSAGES[error?.code] || ["Something went wrong", "Try again in a moment."];
  const usesMic = error?.code === "no_speech" || error?.code === "mic_quiet";
  const mic = usesMic && error.message !== error.code ? ` Microphone in use: ${error.message}.` : "";
  return { code: error?.code || "unknown", title, body: body + mic };
}
