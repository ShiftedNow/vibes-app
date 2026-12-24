import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

/** Only same-site paths, so a crafted link cannot send people elsewhere after sign-in. */
export const safeNext = (next: string | null | undefined, fallback = "/discover") => (next && /^\/(?![/\\])/.test(next) ? next : fallback);
