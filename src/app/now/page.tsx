"use client";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { photoUrl, useMe } from "@/lib/useMe";
import { applyAura, searchVibes, useVibes } from "@/lib/useVibes";
import { energyLabel, OPEN_TO, orb, type CurrentVibe, type NearbyPerson, type OpenTo } from "@/lib/types";
import { Nav } from "@/components/Nav";
import { Avatar } from "@/components/Avatar";
import { CreateVibe } from "@/components/CreateVibe";

const DURATIONS = [{ label: "Next hour", hours: 1 }, { label: "Tonight", hours: 6 }, { label: "This weekend", hours: 48 }];

export default function Now() {
  const me = useMe();
  const { families, vibes, counts, ready, reload } = useVibes();
  const [chosenId, setVibeId] = useState<string | null>(null);
  const [line, setLine] = useState("");
  const [energy, setEnergy] = useState(50);
  const [openTo, setOpenTo] = useState<OpenTo>("Anything");
  const [hours, setHours] = useState(6);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [current, setCurrent] = useState<CurrentVibe | null>(null);
  const [query, setQuery] = useState("");
  const [radius, setRadius] = useState(5);
  const [people, setPeople] = useState<NearbyPerson[]>([]);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  // Load my current vibe, or a vibe picked on Explore (?vibe=...)
  useEffect(() => {
    if (me.loading) return;
    supabase().from("current_vibes").select("*").eq("user_id", me.userId).maybeSingle<CurrentVibe>().then(({ data }) => {
      if (me.profile) setOpenTo(me.profile.open_to);
      const picked = new URLSearchParams(window.location.search).get("vibe");
      if (data) {
        setCurrent(data); setVibeId(data.vibe_id); setLine(data.line ?? ""); setEnergy(data.energy); setOpenTo(data.open_to);
        if (data.lat != null && data.lng != null) setCoords({ lat: data.lat, lng: data.lng });
      }
      if (picked) setVibeId(picked);
    });
  }, [me]);

  const vibeId = chosenId ?? vibes[0]?.id ?? null;
  const vibe = useMemo(() => vibes.find((v) => v.id === vibeId) ?? null, [vibes, vibeId]);
  useEffect(() => { if (vibe) applyAura(vibe.color1, vibe.color2); }, [vibe]);

  const glowing = !!current && new Date(current.until) > new Date() && current.vibe_id === vibeId;

  useEffect(() => {
    if (!current) return;
    let live = true;
    supabase().rpc("people_near_me", { p_radius_km: radius }).then(({ data, error }) => {
      if (live && !error) setPeople((data ?? []) as NearbyPerson[]);
    });
    return () => { live = false; };
  }, [current, radius]);

  function locate() {
    if (!navigator.geolocation) return setStatus("Your browser can't share location. Try another browser.");
    setStatus("Finding you…");
    navigator.geolocation.getCurrentPosition(
      (p) => { setCoords({ lat: p.coords.latitude, lng: p.coords.longitude }); setStatus("Location found. Only an approximate area is saved."); },
      () => setStatus("Location was blocked. Allow it in your browser to see people nearby."),
      { enableHighAccuracy: false, timeout: 10000 },
    );
  }

  async function setMyVibe(e: React.FormEvent) {
    e.preventDefault();
    if (!vibeId || me.loading) return;
    setBusy(true); setStatus("");
    const { error } = await supabase().rpc("set_my_vibe", {
      p_vibe_id: vibeId, p_line: line, p_energy: energy, p_open_to: openTo, p_hours: hours,
      p_lat: coords?.lat ?? null, p_lng: coords?.lng ?? null,
    });
    setBusy(false);
    if (error) return setStatus(error.message);
    const { data } = await supabase().from("current_vibes").select("*").eq("user_id", me.userId).maybeSingle<CurrentVibe>();
    setCurrent(data);
    setStatus(coords ? "You're glowing." : "You're glowing. Share your location to see people nearby.");
    reload();
  }

  async function stopGlowing() {
    if (me.loading) return;
    await supabase().from("current_vibes").delete().eq("user_id", me.userId);
    setCurrent(null); setPeople([]); setStatus("You've stopped glowing.");
  }

  if (me.loading || !ready) return <><Nav /><main><p className="sub">Loading…</p></main></>;

  const quick = vibes.filter((v) => v.is_official).slice(0, 8);
  if (vibe && !quick.some((v) => v.id === vibe.id)) quick.unshift(vibe);
  const matches = searchVibes(vibes, families, query);
  const exact = matches.some((v) => v.name.toLowerCase() === query.trim().toLowerCase());
  const same = people.filter((p) => p.same_vibe), close = people.filter((p) => !p.same_vibe);
  const famName = (slug: string) => families.find((f) => f.slug === slug)?.name ?? "";

  return (
    <>
      <Nav />
      <main>
        <form className="panel glass hero" onSubmit={setMyVibe}>
          <div style={{ display: "grid", gap: 14 }}>
            <h1 className="big">What&apos;s your <em>vibe</em> now?</h1>
            <div className="vwrap">
              {quick.map((v) => (
                <button type="button" key={v.id} className="vchip" aria-pressed={v.id === vibeId} onClick={() => setVibeId(v.id)}>
                  <i style={{ background: orb(v.color1, v.color2) }} />{v.name}
                </button>
              ))}
            </div>
            <div>
              <label htmlFor="q">Or type any vibe</label>
              <input id="q" className="field pill" autoComplete="off" placeholder="poetry at midnight, sauna, need a hug…" value={query} onChange={(e) => setQuery(e.target.value)} />
              {query.trim() && (
                <div style={{ marginTop: 10 }}>
                  {matches.length > 0 && <div className="vwrap">{matches.slice(0, 12).map((v) => (
                    <button type="button" key={v.id} className="vchip" aria-pressed={v.id === vibeId} onClick={() => { setVibeId(v.id); setQuery(""); }}>
                      <i style={{ background: orb(v.color1, v.color2) }} />{v.name}<small>{counts[v.id] ?? 0}</small>
                    </button>
                  ))}</div>}
                  {!exact && query.trim().length >= 2 && (
                    <CreateVibe key={query} name={query.trim()} families={families} guessFamily={matches[0]?.family}
                      onCreated={async (id) => { await reload(); setVibeId(id); setQuery(""); }} />
                  )}
                </div>
              )}
            </div>
            <div><label htmlFor="line">Say a little more</label><input id="line" className="field pill" maxLength={120} value={line} onChange={(e) => setLine(e.target.value)} placeholder="Found a tiny bar with candles and old jazz…" /></div>
            <div className="seg">{DURATIONS.map((d) => <button type="button" key={d.hours} aria-pressed={hours === d.hours} onClick={() => setHours(d.hours)}>{d.label}</button>)}</div>
            <div className="express">
              <div><label htmlFor="energy">Energy: <b style={{ color: "var(--ink)" }}>{energyLabel(energy)}</b></label><input id="energy" type="range" min={0} max={100} step={5} value={energy} onChange={(e) => setEnergy(+e.target.value)} /></div>
              <div><label>Open to</label><div className="seg">{OPEN_TO.map((o) => <button type="button" key={o} aria-pressed={openTo === o} onClick={() => setOpenTo(o)}>{o}</button>)}</div></div>
            </div>
            <div className="seg" style={{ gap: 10, alignItems: "center" }}>
              <button className="btn" disabled={busy || !vibeId}>{busy ? "Saving…" : glowing ? "Update my vibe" : "Set my vibe"}</button>
              <button type="button" className="btn ghost" onClick={locate}>{coords ? "Update location" : "Share my location"}</button>
              {current && <button type="button" className="btn ghost" onClick={stopGlowing}>Stop glowing</button>}
            </div>
            {status && <p className="sub" role="status" style={{ margin: 0 }}>{status}</p>}
          </div>
          <div className="orbBox">
            <div className="orb" style={{ background: vibe ? orb(vibe.color1, vibe.color2) : undefined }}>
              <div>{vibe?.name ?? "Pick a vibe"}<small>{glowing ? "Glowing" : "Not set yet"} · {energyLabel(energy)}<br />open to {openTo.toLowerCase()}</small></div>
            </div>
            <p className="sub">{vibe ? `${counts[vibe.id] ?? 0} people glow with this vibe right now · ${famName(vibe.family)}` : ""}</p>
          </div>
        </form>

        <div className="sec"><h2>Same vibe, near you</h2>
          <div style={{ minWidth: 220 }}><label htmlFor="rad">Within {radius} km</label><input id="rad" type="range" min={1} max={25} value={radius} onChange={(e) => setRadius(+e.target.value)} /></div>
        </div>
        <div className="panel glass">
          {!current ? <p className="sub" style={{ margin: 0 }}>Set your vibe and share your location to see who&apos;s glowing near you.</p>
            : current.lat == null ? <p className="sub" style={{ margin: 0 }}>Share your location, then press Update my vibe, to see people nearby.</p>
            : people.length === 0 ? <p className="sub" style={{ margin: 0 }}>Nobody nearby with this vibe yet. You&apos;re the first to glow. Try a wider distance, or invite a friend.</p>
            : <>
              {same.map((p) => <PersonRow key={p.user_id} p={p} />)}
              {close.length > 0 && <p className="sub" style={{ margin: "16px 0 0" }}>Close to your vibe ({famName(vibe?.family ?? "")})</p>}
              {close.map((p) => <PersonRow key={p.user_id} p={p} />)}
            </>}
          <p className="sub" style={{ marginBottom: 0 }}>Sparks and chat arrive in stage 2.</p>
        </div>
      </main>
    </>
  );
}

function PersonRow({ p }: { p: NearbyPerson }) {
  return (
    <div className="person">
      <Avatar name={p.display_name} src={photoUrl(p.photo_path)} c1={p.color1} c2={p.color2} />
      <div>
        <b>{p.display_name}, {p.age}</b>
        <span>{p.km} km · {p.vibe_name}{p.line ? ` · ${p.line}` : ""}</span>
      </div>
      <span className="tagv">{energyLabel(p.energy)} · {p.open_to.toLowerCase()}</span>
    </div>
  );
}
