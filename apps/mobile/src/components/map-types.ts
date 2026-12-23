import type { DiscoveredPerson, Plan } from "@vibes/shared";
export type MapProps = { center: { lat: number; lng: number }; radius: number; people: DiscoveredPerson[]; plans: Plan[]; onOpen: (path: string) => void };
