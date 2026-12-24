// The Vibes palette, from the prototype. Web copies these into CSS variables (globals.css); mobile reads them here.
export const colors = {
  bg: "#fbf6f2", card: "#ffffff", sunken: "#f7f0ec", ink: "#1e1317", mute: "#6b5a60", dim: "#75656b", line: "#efe4df",
  // "hotText" is a darker coral that stays readable on cream (contrast above 4.5:1).
  hot: "#ff3f6c", hot2: "#ff8a5b", hotText: "#d11f4e", hotSoft: "#ffecf0", live: "#20c977", liveText: "#0f7a47", verified: "#1d6fe0", danger: "#c42121",
} as const;
export const DEFAULT_AURA = { color1: "#ff4f79", color2: "#ff8a5b" };
