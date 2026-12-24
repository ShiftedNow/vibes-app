// The Vibes look: warm off-white, near-black ink, one coral accent, and one deep colour per kind of vibe.
// Web copies the base colours into CSS variables (globals.css); mobile reads them here.
// Every text colour here has at least 4.5:1 contrast on the backgrounds it is used on.
export const colors = {
  bg: "#faf9f7", card: "#ffffff", sunken: "#f3f1ee", ink: "#1a171c", mute: "#57525c", dim: "#6b6670", line: "#e7e4df",
  hot: "#d81f48", hotText: "#c4183f", hotSoft: "#fdeef1", live: "#1fae6b", liveText: "#0f7a47", verified: "#1d63cf", danger: "#b91c1c",
} as const;

const TONES: Record<string, string> = {
  social: "#c2334d", "food-drink": "#8a5a33", adventure: "#b04a18", "night-out": "#7a2e8e", ideas: "#2456c7", wellness: "#1c7a55",
  "deep-talk": "#4b3fa8", "learn-create": "#a03a83", play: "#6a3fc4", travel: "#12708f", chill: "#46638f", romance: "#9c2743",
};
/** The one colour of a kind of vibe. White text is readable on it, and it is readable on white. */
export const toneOf = (category?: string | null) => TONES[category ?? ""] ?? TONES.social!;

const PEOPLE = ["#8c3a4e", "#8a5a33", "#5b4a9c", "#2c6a7d", "#3f6b4a", "#7a4478", "#3d5a93", "#6b5b45"] as const;
/** A steady, quiet colour for each person without a photo. */
export const personTone = (id: string) => PEOPLE[[...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % PEOPLE.length]!;
