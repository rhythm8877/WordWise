const KEY = "wordwise-session";
let memoryId = null;

function newId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  // randomUUID needs HTTPS, so build the same format by hand on plain http.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return hex.replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, "$1-$2-$3-$4-$5");
}

// An anonymous ID for this browser. There is no account behind it.
export function getSessionId() {
  try {
    let id = localStorage.getItem(KEY);
    if (!id) {
      id = newId();
      localStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    // Storage can be blocked in private windows: keep one ID until the tab closes.
    memoryId ||= newId();
    return memoryId;
  }
}
