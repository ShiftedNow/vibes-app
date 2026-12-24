import { Activity, Coffee, Compass, Gamepad2, Heart, Lightbulb, MessagesSquare, Music, Palette, Plane, Sofa, Users, type LucideIcon } from "lucide-react";
import { toneOf } from "@vibes/shared";
import { cn } from "@/lib/utils";

const ICONS: Record<string, LucideIcon> = {
  social: Users, "food-drink": Coffee, adventure: Compass, "night-out": Music, ideas: Lightbulb, wellness: Activity,
  "deep-talk": MessagesSquare, "learn-create": Palette, play: Gamepad2, travel: Plane, chill: Sofa, romance: Heart,
};
export function VibeIcon({ category, className }: { category?: string | null; className?: string }) {
  const Icon = ICONS[category ?? ""] ?? Users;
  return <Icon aria-hidden className={cn("size-4.5 shrink-0", className)} strokeWidth={1.9} />;
}
/** The icon of a kind of vibe on its own colour. */
export const VibeTile = ({ category, className }: { category?: string | null; className?: string }) => (
  <span className={cn("grid size-11 shrink-0 place-items-center rounded-xl text-white [&_svg]:size-5", className)} style={{ background: toneOf(category) }}><VibeIcon category={category} /></span>
);
export const CategoryLabel = ({ slug, name }: { slug: string; name: string }) => <><VibeIcon category={slug} className="size-4" />{name}</>;
