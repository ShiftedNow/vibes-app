import type { ConnectionType, ReportReason, Slot, When } from "./types";

export const DEFAULT_RADIUS_KM = 3;
export const RADIUS_STEPS = [1, 2, 3, 5, 10, 25, 50] as const;
export const MIN_AGE = 18;
export const MESSAGE_PAGE = 40;

export const SLOTS: { value: Slot; label: string }[] = [
  { value: "hour", label: "Next hour" },
  { value: "tonight", label: "Tonight" },
  { value: "tomorrow", label: "Tomorrow" },
  { value: "weekend", label: "This weekend" },
  { value: "custom", label: "Pick a time" },
];
export const WHENS: { value: When; label: string }[] = [
  { value: "any", label: "Any time" },
  { value: "now", label: "Right now" },
  { value: "tonight", label: "Tonight" },
  { value: "tomorrow", label: "Tomorrow" },
  { value: "weekend", label: "This weekend" },
];

export const CONNECTION_TYPES: { value: ConnectionType; label: string; hint: string }[] = [
  { value: "friends", label: "New friends", hint: "People to get to know" },
  { value: "activities", label: "Activity partners", hint: "Someone to do things with" },
  { value: "networking", label: "Networking", hint: "Work, ideas and startups" },
  { value: "social", label: "Just being social", hint: "No plan, good company" },
];
export const SOCIAL_STYLES = [
  { value: "introvert", label: "Quiet energy" },
  { value: "ambivert", label: "Bit of both" },
  { value: "extrovert", label: "Life of the party" },
] as const;
export const GROUP_PREFERENCES = [
  { value: "one_to_one", label: "One to one" },
  { value: "small_group", label: "Small groups" },
  { value: "big_group", label: "The more the merrier" },
  { value: "any", label: "No preference" },
] as const;
export const GENDERS = ["Woman", "Man", "Non-binary"] as const;

export const PROMPT_QUESTIONS = [
  "My ideal spontaneous evening is...",
  "Something I could talk about for hours...",
  "One thing I want to try this year...",
  "You will get on with me if...",
  "The best place in this city is...",
  "Teach me about...",
  "A small thing that makes my day...",
  "I am always up for...",
] as const;

export const REPORT_REASONS: { value: ReportReason; label: string }[] = [
  { value: "harassment", label: "Harassment or threats" },
  { value: "unsafe", label: "I feel unsafe" },
  { value: "inappropriate", label: "Sexual or offensive content" },
  { value: "fake", label: "Fake profile or impersonation" },
  { value: "underage", label: "Seems under 18" },
  { value: "spam", label: "Spam or a scam" },
  { value: "other", label: "Something else" },
];

/** Openers that fit the vibe, so nobody has to start with "hey". */
export const ICEBREAKERS: Record<string, string[]> = {
  social: ["What brought you out today?", "Best person you met this year, and how?", "Busy place or quiet corner?"],
  "food-drink": ["What is your order, and what does it say about you?", "The one place you would cross the city for?", "Window seat or corner table?"],
  adventure: ["Most spontaneous thing you have said yes to?", "Somewhere near here I should see?", "Plan the route or get lost?"],
  "night-out": ["What song gets you up instantly?", "Loud and late, or a good bar and home by one?", "Best night out you have had here?"],
  ideas: ["What are you building at the moment?", "An idea you cannot stop thinking about?", "What problem annoys you enough to fix it?"],
  wellness: ["Morning or evening person?", "What are you training for?", "Fancy company for the next one?"],
  "deep-talk": ["What changed your mind recently?", "What question do you wish people asked you?", "Advice you ignored and should not have?"],
  "learn-create": ["What are you quietly obsessed with lately?", "Last thing you made that you were proud of?", "Best thing someone ever taught you?"],
  play: ["Co-op or competitive?", "Game you could play forever?", "Are you a gracious loser?"],
  travel: ["Best trip that went wrong?", "Next place on your list?", "Window or aisle?"],
  chill: ["Perfect lazy Sunday?", "Film you always recommend?", "Tea, blanket or balcony?"],
};
export const DEFAULT_ICEBREAKERS = ["What caught your eye about this vibe?", "What does a good day look like for you?", "Up for a coffee nearby?"];
export const icebreakersFor = (category?: string | null): string[] => (category ? ICEBREAKERS[category] : undefined) ?? DEFAULT_ICEBREAKERS;

/** For people who do not share device location: a city centre is close enough to start. */
export const CITIES: { name: string; country: string; lat: number; lng: number }[] = [
  ["London", "United Kingdom", 51.5074, -0.1278], ["Manchester", "United Kingdom", 53.4808, -2.2426], ["Birmingham", "United Kingdom", 52.4862, -1.8904],
  ["Bristol", "United Kingdom", 51.4545, -2.5879], ["Leeds", "United Kingdom", 53.8008, -1.5491], ["Liverpool", "United Kingdom", 53.4084, -2.9916],
  ["Edinburgh", "United Kingdom", 55.9533, -3.1883], ["Glasgow", "United Kingdom", 55.8642, -4.2518], ["Cardiff", "United Kingdom", 51.4816, -3.1791],
  ["Belfast", "United Kingdom", 54.5973, -5.9301], ["Brighton", "United Kingdom", 50.8225, -0.1372], ["Oxford", "United Kingdom", 51.752, -1.2577],
  ["Cambridge", "United Kingdom", 52.2053, 0.1218], ["Dublin", "Ireland", 53.3498, -6.2603], ["Paris", "France", 48.8566, 2.3522],
  ["Berlin", "Germany", 52.52, 13.405], ["Amsterdam", "Netherlands", 52.3676, 4.9041], ["Barcelona", "Spain", 41.3874, 2.1686],
  ["Lisbon", "Portugal", 38.7223, -9.1393], ["Rome", "Italy", 41.9028, 12.4964], ["Kathmandu", "Nepal", 27.7172, 85.324],
  ["Pokhara", "Nepal", 28.2096, 83.9856], ["Delhi", "India", 28.6139, 77.209], ["Mumbai", "India", 19.076, 72.8777],
  ["Bengaluru", "India", 12.9716, 77.5946], ["Dubai", "United Arab Emirates", 25.2048, 55.2708], ["Singapore", "Singapore", 1.3521, 103.8198],
  ["Sydney", "Australia", -33.8688, 151.2093], ["Melbourne", "Australia", -37.8136, 144.9631], ["New York", "United States", 40.7128, -74.006],
  ["Los Angeles", "United States", 34.0522, -118.2437], ["San Francisco", "United States", 37.7749, -122.4194], ["Toronto", "Canada", 43.6532, -79.3832],
].map(([name, country, lat, lng]) => ({ name, country, lat, lng }) as { name: string; country: string; lat: number; lng: number });
