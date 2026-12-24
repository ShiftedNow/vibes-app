import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

export function setAura(c1: string, c2: string) {
  document.documentElement.style.setProperty("--a1", c1);
  document.documentElement.style.setProperty("--a2", c2);
}
/** Only same-site paths, so a crafted link cannot send people elsewhere after sign-in. */
export const safeNext = (next: string | null | undefined, fallback = "/discover") => (next && /^\/(?![/\\])/.test(next) ? next : fallback);
