import type { Notification } from "./types";

/** Distances are already rounded by the server; this only words them. */
export const distanceLabel = (km: number | null | undefined) =>
  km == null ? null : km < 1 ? "Under 1 km away" : `About ${Number.isInteger(km) ? km : km.toFixed(1)} km away`;

export const energyLabel = (e: number) => (e < 25 ? "Calm" : e < 50 ? "Easy-going" : e < 75 ? "Playful" : "Wild");

export const matchLabel = (score: number) => (score >= 75 ? "Great match" : score >= 50 ? "Good match" : "Worth a hello");

export const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

/** Where tapping a notification goes. Web paths; the mobile app uses the same routes. */
export function notificationPath(n: Pick<Notification, "type" | "data">): string {
  if (n.data.conversation_id) return `/chats/${n.data.conversation_id}`;
  if (n.data.plan_id) return `/plans/${n.data.plan_id}`;
  if (n.type === "spark_received") return "/sparks";
  if (n.type === "vibe_match") return "/discover";
  if (n.type === "plan_declined") return "/plans";
  return "/notifications";
}

/** Database errors are written for people. Anything else gets a plain message. */
export function errorMessage(e: unknown): string {
  const err = e as { message?: string; code?: string } | null;
  const m = err?.message ?? "";
  if (/failed to fetch|network request failed|load failed/i.test(m)) return "You seem to be offline. Check your connection and try again.";
  if (err?.code === "P0001" || err?.code === "P0404" || err?.code === "P0429" || err?.code === "42501" || err?.code === "28000") {
    return /permission denied|row-level security/i.test(m) ? "You do not have access to that." : m;
  }
  if (/invalid login credentials/i.test(m)) return "That email and password do not match.";
  if (/email not confirmed/i.test(m)) return "Confirm your email first. Check your inbox for the link.";
  if (/user is banned/i.test(m)) return "This account has been closed for breaking the community rules.";
  if (/already registered/i.test(m)) return "There is already an account with that email. Try signing in.";
  if (/rate limit|too many|security purposes/i.test(m)) return "Too many tries. Wait a minute and try again.";
  if (/password/i.test(m) && m.length < 160) return m;
  return "Something went wrong. Please try again.";
}
