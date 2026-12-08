"use client";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import type { Family, Vibe } from "@/lib/types";

/** All vibe families, vibes, and how many people glow with each right now. */
export function useVibes() {
  const [families, setFamilies] = useState<Family[]>([]);
  const [vibes, setVibes] = useState<Vibe[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [ready, setReady] = useState(false);

  const apply = useCallback((r: Loaded) => {
    setFamilies(r.families); setVibes(r.vibes); setCounts(r.counts); setReady(true);
  }, []);
  const load = useCallback(() => fetchVibes().then(apply), [apply]);

  useEffect(() => {
    let live = true;
    fetchVibes().then((r) => { if (live) apply(r); });
    return () => { live = false; };
  }, [apply]);
  return { families, vibes, counts, ready, reload: load };
}

type Loaded = { families: Family[]; vibes: Vibe[]; counts: Record<string, number> };

async function fetchVibes(): Promise<Loaded> {
    const [f, v, c] = await Promise.all([
      supabase().from("vibe_families").select("*").order("sort"),
      supabase().from("vibes").select("id,name,family,color1,color2,is_official").order("created_at"),
      supabase().rpc("vibe_counts"),
    ]);
    return {
      families: (f.data ?? []) as Family[],
      vibes: (v.data ?? []) as Vibe[],
      counts: Object.fromEntries(((c.data ?? []) as { vibe_id: string; people: number }[]).map((r) => [r.vibe_id, Number(r.people)])),
    };
}

/** Vibes whose name or family matches what someone typed. */
export function searchVibes(vibes: Vibe[], families: Family[], q: string) {
  const ql = q.trim().toLowerCase();
  if (!ql) return [];
  const words = ql.split(/[^a-z0-9]+/).filter((w) => w.length > 2);
  const famName = (slug: string) => families.find((f) => f.slug === slug)?.name.toLowerCase() ?? "";
  return vibes.filter((v) => {
    const n = v.name.toLowerCase();
    return n.includes(ql) || words.some((w) => n.includes(w)) || famName(v.family).includes(ql);
  });
}

export function applyAura(c1: string, c2: string) {
  document.documentElement.style.setProperty("--a1", c1);
  document.documentElement.style.setProperty("--a2", c2);
}
