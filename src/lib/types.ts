export type OpenTo = "Date" | "Friends" | "Group" | "Anything";
export const OPEN_TO: OpenTo[] = ["Date", "Friends", "Group", "Anything"];

export type Family = { slug: string; name: string; color1: string; color2: string; sort: number };
export type Vibe = { id: string; name: string; family: string; color1: string; color2: string; is_official: boolean };

export type Profile = {
  id: string;
  display_name: string;
  birthdate: string;
  bio: string | null;
  photo_path: string | null;
  neighbourhood: string | null;
  open_to: OpenTo;
};

export type CurrentVibe = {
  vibe_id: string;
  line: string | null;
  energy: number;
  open_to: OpenTo;
  until: string;
  lat: number | null;
  lng: number | null;
};

export type NearbyPerson = {
  user_id: string;
  display_name: string;
  age: number;
  photo_path: string | null;
  open_to: OpenTo;
  vibe_id: string;
  vibe_name: string;
  family: string;
  color1: string;
  color2: string;
  line: string | null;
  energy: number;
  km: number;
  same_vibe: boolean;
  until: string;
};

export const energyLabel = (e: number) => (e < 25 ? "Calm" : e < 50 ? "Easy-going" : e < 75 ? "Playful" : "Wild");

export const orb = (c1: string, c2: string) =>
  `radial-gradient(circle at 32% 28%, rgba(255,255,255,.85), ${c1} 30%, ${c2} 72%, #12060a)`;
