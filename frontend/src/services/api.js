// The only place the frontend talks to the backend. Every request goes to the API Gateway.
const ORIGIN = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
const BASE = `${ORIGIN}/api`;

// An error that remembers the HTTP status, so screens can react to 429 / 502 / 503.
// status 0 means the browser could not reach the gateway at all.
export class ApiError extends Error {
  constructor(message, status = 0, retryAfter = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.retryAfter = retryAfter;
  }

  get unavailable() {
    return this.status === 0 || this.status === 502 || this.status === 503 || this.status === 504;
  }
}

export async function api(path, method = "GET", body) {
  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError("Cannot reach the server. Make sure the API Gateway is running.", 0);
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const status = !data && res.status >= 500 ? 503 : res.status;
    throw new ApiError(data?.error || `Request failed (${res.status})`, status, res.headers.get("Retry-After"));
  }
  return data;
}

// Turns any error into a short message for the screen. `feature` names the part of the app that
// failed, so a 502/503 only blames that feature and the rest of the page keeps working.
export function describeError(err, feature = "This feature") {
  if (!(err instanceof ApiError)) return err?.message || "Something went wrong. Please try again.";
  if (err.status === 0) return err.message;
  if (err.status === 502 || err.status === 503 || err.status === 504) {
    return `${feature} is temporarily unavailable. The rest of the app still works. Please try again in a moment.`;
  }
  if (err.status === 429) {
    const wait = err.retryAfter ? ` Try again in about ${err.retryAfter} seconds.` : " Please wait a moment and try again.";
    return `${feature} is busy right now.${wait}`;
  }
  return err.message;
}
