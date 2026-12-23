"use client";
/* eslint-disable @next/next/no-img-element -- photos are already resized before upload and come from Supabase Storage */
import { DEFAULT_AURA } from "@vibes/shared";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { api } from "@/lib/supabase/client";

type P = { id: string; name: string; photo_path: string | null };
/** A steady colour pair per person, for anyone without a photo. */
const PAIRS = [["#ff4f79", "#b5179e"], ["#ff7a3d", "#ff3f8e"], ["#d98b4f", "#8c4a2f"], ["#7b6bff", "#2d2a8f"], ["#ffae3d", "#f0533c"], ["#22c3b4", "#2d6be0"], ["#f07cc4", "#8b3fd1"], ["#34c98e", "#127a6b"]] as const;
export const pairFor = (id: string) => PAIRS[[...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % PAIRS.length]!;
export const glow = (c1: string, c2: string) => `radial-gradient(circle at 30% 22%, rgb(255 255 255 / .5), transparent 52%), linear-gradient(150deg, ${c1}, ${c2})`;

/** Fills its parent with the person's photo, or their initial on a gradient. */
export function Portrait({ person, letter = "text-[1em]" }: { person: P; letter?: string }) {
  const [broken, setBroken] = useState<string | null>(null);
  const url = api().photoUrl(person.photo_path), [a, b] = pairFor(person.id);
  return (
    <span className="absolute inset-0 grid place-items-center overflow-hidden" style={{ background: glow(a, b) }}>
      <span aria-hidden className={cn("font-serif text-white/90 italic", letter)}>{person.name.slice(0, 1).toUpperCase()}</span>
      {url && broken !== url && <img src={url} alt="" loading="lazy" onError={() => setBroken(url)} className="absolute inset-0 size-full object-cover" />}
    </span>
  );
}
export function Avatar({ person, size = 44, online, ring, className }: { person: P; size?: number; online?: boolean; ring?: boolean; className?: string }) {
  return (
    <span className={cn("relative inline-block shrink-0 rounded-full", className)} style={{ width: size, height: size, fontSize: size * 0.42 }}>
      <span className={cn("absolute inset-0 overflow-hidden rounded-full", ring && "ring-[3px] ring-white")}><Portrait person={person} /></span>
      {online && <span title="Online now" className="absolute right-0 bottom-0 size-3 animate-pulse-ring rounded-full border-2 border-white bg-live" />}
    </span>
  );
}
export const Faces = ({ people, size = 30, max = 4 }: { people: P[]; size?: number; max?: number }) => (
  <span className="flex">{people.slice(0, max).map((p, i) => <Avatar key={p.id} person={p} size={size} ring className={i ? "-ml-2.5" : ""} />)}</span>
);
export const auraOf = (v?: { color1: string; color2: string } | null) => (v ? { color1: v.color1, color2: v.color2 } : DEFAULT_AURA);
export function Tag({ children, className, style }: { children: ReactNode; className?: string; style?: React.CSSProperties }) {
  return <span style={style} className={cn("inline-flex items-center gap-1.5 rounded-full bg-sunken px-3 py-1 text-[13px] font-semibold text-mute", className)}>{children}</span>;
}
export const DemoTag = ({ show }: { show: boolean }) => (show ? <Tag className="bg-[#fff3cd] text-[#6b4e00]">Demo</Tag> : null);
