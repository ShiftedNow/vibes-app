"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useMe } from "@/lib/useMe";
import { searchVibes, useVibes } from "@/lib/useVibes";
import { orb, type Vibe } from "@/lib/types";
import { Nav } from "@/components/Nav";
import { CreateVibe } from "@/components/CreateVibe";

export default function Explore() {
  const me = useMe();
  const router = useRouter();
  const { families, vibes, counts, ready } = useVibes();
  const [query, setQuery] = useState("");
  useEffect(() => { document.title = "Explore vibes"; }, []);

  if (me.loading || !ready) return <><Nav /><main><p className="sub">Loading…</p></main></>;

  const pick = (id: string) => router.push(`/now?vibe=${encodeURIComponent(id)}`);
  const chip = (v: Vibe) => (
    <button type="button" key={v.id} className="vchip" onClick={() => pick(v.id)}>
      <i style={{ background: orb(v.color1, v.color2) }} />{v.name}<small>{counts[v.id] ?? 0}</small>
    </button>
  );
  const matches = searchVibes(vibes, families, query);
  const exact = matches.some((v) => v.name.toLowerCase() === query.trim().toLowerCase());
  const mine = vibes.filter((v) => !v.is_official);

  return (
    <>
      <Nav />
      <main>
        <div className="sec" style={{ marginTop: 0 }}><h2>Every vibe has a place</h2><span className="sub">Search, browse, or create a vibe that doesn&apos;t exist yet</span></div>
        <div className="panel glass">
          <label htmlFor="q">Type any vibe</label>
          <input id="q" className="field pill" style={{ fontSize: 18, minHeight: 54 }} autoComplete="off" placeholder="Try: poetry at midnight, sauna, karaoke, need a hug" value={query} onChange={(e) => setQuery(e.target.value)} />
          {query.trim() && (
            <div style={{ marginTop: 14 }}>
              {matches.length ? <div className="vwrap">{matches.map(chip)}</div> : <p className="sub">No one has named this vibe yet. Make it yours.</p>}
              {!exact && query.trim().length >= 2 && <CreateVibe key={query} name={query.trim()} families={families} guessFamily={matches[0]?.family} onCreated={pick} />}
            </div>
          )}
        </div>
        {mine.length > 0 && (
          <div className="fam"><h3><i style={{ background: "var(--a1)" }} />Created by the community</h3><div className="vwrap">{mine.map(chip)}</div></div>
        )}
        {families.map((f) => (
          <div className="fam" key={f.slug}>
            <h3><i style={{ background: orb(f.color1, f.color2) }} />{f.name}</h3>
            <div className="vwrap">{vibes.filter((v) => v.family === f.slug && v.is_official).map(chip)}</div>
          </div>
        ))}
      </main>
    </>
  );
}
