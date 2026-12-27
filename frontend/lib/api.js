import { AppError } from "./errors";

const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/+$/, "");

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, { signal: AbortSignal.timeout(20000), ...options });
  } catch {
    throw new AppError("network");
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new AppError(body?.error?.code || "server_error", body?.error?.message);
  }
  return response.status === 204 ? null : response.json();
}

export const getWords = (level) => request(`/api/words?difficulty=${level}`);
export const getSpeechToken = (fresh) => request(`/api/speech/token${fresh ? "?fresh=true" : ""}`);
export const getProgress = (sessionId) => request(`/api/progress/${sessionId}`);
export const resetProgress = (sessionId) => request(`/api/progress/${sessionId}`, { method: "DELETE" });
export const saveAttempt = (attempt) =>
  request("/api/attempts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(attempt),
  });
export const audioUrl = (wordId) => `${API_URL}/api/speech/audio/${encodeURIComponent(wordId)}`;
