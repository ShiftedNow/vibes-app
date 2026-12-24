import { toneOf } from "@vibes/shared";
import { Activity, Coffee, Compass, Gamepad2, Heart, Lightbulb, MessagesSquare, Music, Palette, Plane, Sofa, Users, type LucideIcon } from "lucide-react-native";
import { View } from "react-native";

/** Same icons as the website. */
const ICONS: Record<string, LucideIcon> = {
  social: Users, "food-drink": Coffee, adventure: Compass, "night-out": Music, ideas: Lightbulb, wellness: Activity,
  "deep-talk": MessagesSquare, "learn-create": Palette, play: Gamepad2, travel: Plane, chill: Sofa, romance: Heart,
};
export function VibeIcon({ category, size = 18, color }: { category?: string | null; size?: number; color?: string }) {
  const Icon = ICONS[category ?? ""] ?? Users;
  return <Icon size={size} color={color ?? toneOf(category)} strokeWidth={1.9} />;
}
/** The icon of a kind of vibe on its own colour. */
export const VibeTile = ({ category, size = 44 }: { category?: string | null; size?: number }) => (
  <View style={{ width: size, height: size, borderRadius: size * 0.27, backgroundColor: toneOf(category), alignItems: "center", justifyContent: "center" }}><VibeIcon category={category} size={size * 0.46} color="#fff" /></View>
);
