"use client";
import { distanceLabel, planTime, type Plan } from "@vibes/shared";
import { Clock, MapPin } from "lucide-react";
import Link from "next/link";
import { DemoTag, Faces, Tag } from "./avatar";
import { VibeTile } from "./vibe-icon";
import { cn } from "@/lib/utils";

export function planBadge(p: Plan): string | null {
  if (p.status === "cancelled") return "Cancelled";
  if (p.status === "completed") return "Over";
  if (p.under_review) return "Being reviewed";
  if (p.is_host) return "Hosting";
  return p.my_status === "approved" ? "Going" : p.my_status === "requested" ? "Asked to join" : p.my_status === "invited" ? "You are invited" : null;
}
export function PlanCard({ plan: p, className }: { plan: Plan; className?: string }) {
  const left = p.max_participants - p.going, badge = planBadge(p);
  return (
    <Link href={`/plans/${p.id}`} className={cn("panel flex flex-col gap-4 p-5 transition hover:border-[#cfcac3] hover:shadow-lift", p.status !== "scheduled" && "opacity-65", className)}>
      <span className="flex items-start justify-between gap-3"><VibeTile category={p.category} /><span className="flex flex-wrap justify-end gap-1.5">{badge && <Tag className="bg-ink text-white">{badge}</Tag>}<DemoTag show={p.host.is_demo} /></span></span>
      <span className="grid gap-1.5"><span className="text-xl leading-snug font-semibold tracking-tight">{p.title}</span>
        <span className="flex items-center gap-2 text-[15px] text-mute"><Clock className="size-4 shrink-0" aria-hidden />{planTime(p.starts_at)}</span>
        <span className="flex items-center gap-2 text-[15px] text-mute"><MapPin className="size-4 shrink-0" aria-hidden /><span className="truncate">{p.area_label}{p.distance_km != null && `, ${distanceLabel(p.distance_km)!.replace(/^\w/, (c) => c.toLowerCase())}`}</span></span></span>
      <span className="mt-auto flex items-center gap-2.5 border-t border-line pt-4 text-sm font-medium text-mute"><Faces people={[p.host, ...p.friends_going]} />{p.going} of {p.max_participants} going
        {p.status === "scheduled" && left <= 2 && <span className="ml-auto font-semibold text-hot-text">{left > 0 ? `${left} ${left === 1 ? "spot" : "spots"} left` : "Full"}</span>}</span>
    </Link>
  );
}
