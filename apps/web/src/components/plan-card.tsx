"use client";
import { distanceLabel, planTime, type Plan } from "@vibes/shared";
import { MapPin } from "lucide-react";
import Link from "next/link";
import { DemoTag, Faces } from "./avatar";
import { cn } from "@/lib/utils";

export const planBg = (p: { color1: string; color2: string }) => `linear-gradient(100deg, rgb(18 7 11 / .72), rgb(18 7 11 / .42) 60%, rgb(18 7 11 / .15)), linear-gradient(135deg, ${p.color1}, ${p.color2})`;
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
    <Link href={`/plans/${p.id}`} style={{ background: planBg(p) }} className={cn("group relative flex min-h-52 flex-col justify-between gap-5 overflow-hidden rounded-card p-5 text-white shadow-soft transition duration-300 ease-soft hover:-translate-y-1 hover:shadow-lift", p.status !== "scheduled" && "saturate-50", className)}>
      <span aria-hidden className="absolute -right-3 -bottom-5 text-[8rem] leading-none opacity-25 transition duration-500 group-hover:scale-110">{p.emoji}</span>
      <span className="relative flex flex-wrap items-center justify-between gap-2 text-[13px] font-bold"><span className="rounded-full bg-black/30 px-3 py-1">{planTime(p.starts_at)}</span>{badge ? <span className="rounded-full bg-white px-3 py-1 text-ink">{badge}</span> : <DemoTag show={p.host.is_demo} />}</span>
      <span className="relative"><span className="block font-serif text-[1.75rem] leading-[1.08]">{p.title}</span>
        <span className="mt-1.5 flex items-center gap-1.5 text-sm"><MapPin className="size-3.5 shrink-0" aria-hidden /><span className="truncate">{p.area_label}{p.distance_km != null && ` · ${distanceLabel(p.distance_km)!.replace(/^\w/, (c) => c.toLowerCase())}`}</span></span></span>
      <span className="relative flex items-center gap-3 text-sm font-semibold"><Faces people={[p.host, ...p.friends_going]} />
        <span className="grid gap-1">{p.going} of {p.max_participants} going<span className="h-1 w-24 overflow-hidden rounded-full bg-white/25"><i className="block h-full rounded-full bg-[#ffd166]" style={{ width: `${Math.min(100, (p.going / p.max_participants) * 100)}%` }} /></span></span>
        {p.status === "scheduled" && left > 0 && left <= 2 && <span className="text-[#ffe08f]">{left} {left === 1 ? "spot" : "spots"} left</span>}{left <= 0 && <span className="text-[#ffe08f]">Full</span>}</span>
    </Link>
  );
}
