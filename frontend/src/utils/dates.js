// Dates are YYYY-MM-DD strings in local time, which is the format the backend expects.
export function toIso(date) {
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${m}-${d}`;
}

export function parseIso(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

// The planner weeks start on Sunday
export function sundayOf(iso) {
  const date = parseIso(iso);
  date.setDate(date.getDate() - date.getDay());
  return toIso(date);
}

export function currentSunday() {
  return sundayOf(toIso(new Date()));
}

export function addDays(iso, days) {
  const date = parseIso(iso);
  date.setDate(date.getDate() + days);
  return toIso(date);
}

export function dayLabel(iso) {
  return parseIso(iso).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
}

export function isValidIso(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text || "")) return false;
  return toIso(parseIso(text)) === text;
}
