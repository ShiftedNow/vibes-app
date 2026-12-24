import type { Slot } from "./types";

// Mirrors private.vibe_window() in the database, which has the final say.
// Used to preview "Tonight, 5 PM to 3 AM" before anything is saved.
// A day runs until 3 AM, so at 1 AM "tonight" still means the night you are in.

const at = (base: Date, days: number, hour: number) => new Date(base.getFullYear(), base.getMonth(), base.getDate() + days, hour);
const later = (a: Date, b: Date) => (a > b ? a : b);

export function vibeWindow(slot: Exclude<Slot, "custom">, now = new Date()): { start: Date; end: Date } {
  const day = new Date(now);
  day.setHours(day.getHours() - 3);
  if (slot === "hour") return { start: now, end: new Date(now.getTime() + 3600_000) };
  if (slot === "tonight") return { start: later(now, at(day, 0, 17)), end: at(day, 1, 3) };
  if (slot === "tomorrow") return { start: at(day, 1, 6), end: at(day, 2, 3) };
  const toFriday = 5 - (day.getDay() || 7);
  return { start: later(now, at(day, toFriday, 17)), end: at(day, toFriday + 3, 3) };
}

export const deviceTimeZone = () => {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/London"; } catch { return "Europe/London"; }
};

const clock = (d: Date) => d.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true }).replace(":00", "").replace(/\s?([ap]m)/i, (_, m: string) => " " + m.toUpperCase());

/** Whole days between two dates, on the calendar. */
const dayGap = (a: Date, b: Date) => Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86400_000);

export const planTime = (iso: string, now = new Date()) => { const d = new Date(iso); return `${nightLabel(d, now)}, ${clock(d)}`; };
/** The app's day runs until 3 AM, so at 1 AM "tonight" is still going on. */
const early = (d: Date) => new Date(d.getTime() - 3 * 3600_000);
/** Like dayLabel, but half past midnight still belongs to the night before. */
function nightLabel(d: Date, now: Date): string {
  return d.getHours() < 3 && dayGap(early(now), early(d)) === 0 ? "Tonight" : dayLabel(d, now);
}

export function dayLabel(d: Date, now = new Date()): string {
  const gap = dayGap(now, d);
  if (gap === 0) return d.getHours() >= 17 && now.getHours() >= 3 ? "Tonight" : "Today"; // at 1 AM, "tonight" is the night you are still in
  if (gap === 1) return "Tomorrow";
  if (gap === -1) return "Yesterday";
  if (gap > 1 && gap < 7) return d.toLocaleDateString("en-GB", { weekday: "long" });
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

export const clockTime = (iso: string) => clock(new Date(iso));

/** Short label for a vibe's time: "45 min left", "Tonight", "This weekend", "Sat, 2 PM". */
export function vibeTimeLabel(v: { slot: Slot; starts_at: string; ends_at: string }, now = new Date()): string {
  const start = new Date(v.starts_at), end = new Date(v.ends_at);
  if (end <= now) return "Ended";
  const minutes = Math.ceil((end.getTime() - now.getTime()) / 60_000);
  if (start <= now && minutes < 90) return `${minutes} min left`;
  if (v.slot === "tonight") return "Tonight";
  if (v.slot === "tomorrow") return dayGap(early(now), start) === 1 ? "Tomorrow" : start <= now ? `Until ${clock(end)}` : dayLabel(start, now);
  if (v.slot === "weekend") return "This weekend";
  return start <= now ? `Until ${dayGap(now, end) === 0 ? clock(end) : `${dayLabel(end, now)}, ${clock(end)}`}` : `${dayLabel(start, now)}, ${clock(start)}`;
}

export function windowPreview(start: Date, end: Date, now = new Date()): string {
  const from = start <= now ? "Now" : `${dayLabel(start, now)}, ${clock(start)}`;
  const gap = dayGap(start, end);
  // Ending at 3 AM is still "that night" to a person.
  const until = gap === 0 || (gap === 1 && end.getHours() <= 5) ? clock(end) : `${end.toLocaleDateString("en-GB", { weekday: "short" })} ${clock(end)}`;
  return `${from} until ${until}`;
}

export function timeAgo(iso: string, now = new Date()): string {
  const s = Math.max(0, (now.getTime() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 604800) return `${Math.floor(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function ageFrom(birthdate: string, now = new Date()): number {
  const [y = 0, m = 1, d = 1] = birthdate.split("-").map(Number);
  const before = now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d);
  return now.getFullYear() - y - (before ? 1 : 0);
}
