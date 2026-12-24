"use client";
/* eslint-disable @next/next/no-img-element -- photos are already resized before upload and come from Supabase Storage */
import { personTone } from "@vibes/shared";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { api } from "@/lib/supabase/client";

type P = { id: string; name: string; photo_path: string | null };

/** Fills its parent with the person's photo, or their initial on a quiet colour. */
export function Portrait({ person, letter = "text-[1em]" }: { person: P; letter?: string }) {
  const [broken, setBroken] = useState<string | null>(null);
  const url = api().photoUrl(person.photo_path);
  return (
    <span className="absolute inset-0 grid place-items-center overflow-hidden" style={{ background: personTone(person.id) }}>
      <span aria-hidden className={cn("font-semibold text-white", letter)}>{person.name.slice(0, 1).toUpperCase()}</span>
      {url && broken !== url && <img src={url} alt="" loading="lazy" onError={() => setBroken(url)} className="absolute inset-0 size-full object-cover" />}
    </span>
  );
}
export function Avatar({ person, size = 44, online, ring, className }: { person: P; size?: number; online?: boolean; ring?: boolean; className?: string }) {
  return (
    <span className={cn("relative inline-block shrink-0 rounded-full", className)} style={{ width: size, height: size, fontSize: size * 0.4 }}>
      <span className={cn("absolute inset-0 overflow-hidden rounded-full", ring && "ring-2 ring-white")}><Portrait person={person} /></span>
      {online && <span title="Online now" className="absolute right-0 bottom-0 size-3 rounded-full border-2 border-white bg-live" />}
    </span>
  );
}
export const Faces = ({ people, size = 28, max = 4 }: { people: P[]; size?: number; max?: number }) => (
  <span className="flex">{people.slice(0, max).map((p, i) => <Avatar key={p.id} person={p} size={size} ring className={i ? "-ml-2" : ""} />)}</span>
);
export function Tag({ children, className, style }: { children: ReactNode; className?: string; style?: React.CSSProperties }) {
  return <span style={style} className={cn("inline-flex min-h-7 items-center gap-1.5 rounded-lg bg-sunken px-2.5 text-[13px] font-medium text-mute", className)}>{children}</span>;
}
export const DemoTag = ({ show }: { show: boolean }) => (show ? <Tag className="bg-[#fff3cd] text-[#6b4e00]">Demo</Tag> : null);
