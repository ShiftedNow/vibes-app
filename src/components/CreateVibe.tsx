"use client";
import { useState } from "react";
import { supabase } from "@/lib/supabase/client";
import type { Family } from "@/lib/types";

/** Lets someone turn words that aren't a vibe yet into a new vibe. */
export function CreateVibe({ name: initial, families, guessFamily, onCreated }: {
  name: string; families: Family[]; guessFamily?: string; onCreated: (id: string) => void;
}) {
  const [name, setName] = useState(initial);
  const [family, setFamily] = useState(guessFamily ?? "deep-talk");
  const [colour, setColour] = useState(guessFamily ?? "deep-talk");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function create(e: React.FormEvent) {
    e.preventDefault();
    const c = families.find((f) => f.slug === colour)!;
    setBusy(true); setError("");
    const { data, error } = await supabase().rpc("create_vibe", { p_name: name, p_family: family, p_color1: c.color1, p_color2: c.color2 });
    setBusy(false);
    if (error) return setError(error.message);
    onCreated(data as string);
  }

  return (
    <form className="panel glass form" onSubmit={create} style={{ marginTop: 14, borderRadius: 22 }}>
      <b style={{ fontSize: 17 }}>Create “{name || initial}” as a new vibe</b>
      <div className="two">
        <div><label htmlFor="cvName">Name it</label><input id="cvName" className="field pill" maxLength={40} minLength={2} required value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div><label htmlFor="cvFam">Closest family, so we can match you</label>
          <select id="cvFam" className="field pill" value={family} onChange={(e) => { setFamily(e.target.value); setColour(e.target.value); }}>
            {families.map((f) => <option key={f.slug} value={f.slug}>{f.name}</option>)}
          </select>
        </div>
      </div>
      <div><label>Its colour</label>
        <div className="seg">{families.map((f) => (
          <button type="button" key={f.slug} aria-label={`${f.name} colour`} aria-pressed={colour === f.slug} onClick={() => setColour(f.slug)}
            style={{ width: 44, height: 44, padding: 0, background: `radial-gradient(circle at 30% 30%, #fff, ${f.color1} 45%, ${f.color2})`, borderColor: colour === f.slug ? "#fff" : "transparent", borderWidth: 2 }} />
        ))}</div>
      </div>
      {error && <p className="err">{error}</p>}
      <button className="btn" style={{ justifySelf: "start" }} disabled={busy}>{busy ? "Creating…" : "Create and glow with it"}</button>
    </form>
  );
}
