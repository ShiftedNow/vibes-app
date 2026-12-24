"use client";
import { CITIES, errorMessage, type Interest } from "@vibes/shared";
import { useQueryClient } from "@tanstack/react-query";
import { Camera, LocateFixed, Loader2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Portrait } from "./avatar";
import { Button, Chips, toggleIn } from "./ui";
import { useCatalog } from "@/lib/queries";
import { preparePhoto } from "@/lib/photo";
import { api } from "@/lib/supabase/client";

export function PhotoPicker({ userId, name, path, onChange }: { userId: string; name: string; path: string | null; onChange: (path: string) => void }) {
  const input = useRef<HTMLInputElement>(null), [busy, setBusy] = useState(false);
  async function pick(file?: File) {
    if (!file) return;
    setBusy(true);
    try {
      const path = await api().uploadPhoto(userId, await preparePhoto(file), "image/jpeg", crypto.randomUUID());
      await api().saveProfile({ photo_path: path });
      onChange(path);
    } catch (e) { toast.error(e instanceof Error && /photo/.test(e.message) ? e.message : errorMessage(e)); }
    setBusy(false);
  }
  return (
    <div className="flex items-center gap-5">
      <button type="button" onClick={() => input.current?.click()} aria-label={path ? "Change your photo" : "Add a photo"} className="relative h-40 w-32 shrink-0 overflow-hidden rounded-[1.75rem] border-[5px] border-white shadow-lift">
        <Portrait person={{ id: userId, name: name || "?", photo_path: path }} letter="text-6xl" />
        <span className="absolute inset-x-0 bottom-0 grid place-items-center bg-ink/45 py-1.5 text-white">{busy ? <Loader2 className="size-5 animate-spin" /> : <Camera className="size-5" />}</span>
      </button>
      <div><p className="font-semibold">{path ? "Looking good" : "Add a photo of you"}</p><p className="mt-1 text-sm text-mute">People say yes more often when they can see who they are meeting.</p>
        <Button variant="outline" size="sm" className="mt-3" onClick={() => input.current?.click()} loading={busy}>{path ? "Change photo" : "Choose a photo"}</Button></div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" aria-label="Photo file" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
    </div>
  );
}

export function InterestPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const { data } = useCatalog();
  const option = (i: Interest) => ({ value: i.slug, label: <><span aria-hidden>{i.emoji}</span>{i.name}</> });
  return <Chips label="Interests" size="sm" options={(data?.interests ?? []).map(option)} value={value} onChange={(v) => (value.length >= 15 && !value.includes(v) ? toast("15 is the limit. Remove one first.") : onChange(toggleIn(value, v)))} />;
}

/** Device location, or a city for people who would rather not share it. */
export function LocationPicker({ onSet, current }: { onSet?: (label: string | null) => void; current?: string | null }) {
  const qc = useQueryClient(), [busy, setBusy] = useState(false), [note, setNote] = useState<string>();
  async function save(l: { lat: number; lng: number; label: string | null }) {
    setBusy(true); setNote(undefined);
    try {
      await api().setLocation(l);
      for (const k of ["me", "discover", "plans", "feed"]) void qc.invalidateQueries({ queryKey: [k] });
      onSet?.(l.label);
    } catch (e) { setNote(errorMessage(e)); }
    setBusy(false);
  }
  function locate() {
    if (!navigator.geolocation) return setNote("This browser cannot share a location. Pick a city instead.");
    setBusy(true);
    navigator.geolocation.getCurrentPosition((p) => void save({ lat: p.coords.latitude, lng: p.coords.longitude, label: null }),
      () => { setBusy(false); setNote("We could not get your location. Allow it in your browser, or pick a city."); }, { timeout: 12_000, maximumAge: 300_000 });
  }
  return (
    <div className="grid gap-3">
      <Button variant="dark" onClick={locate} loading={busy}><LocateFixed className="size-5" />Use my location</Button>
      <label className="grid gap-1.5 text-sm font-semibold text-mute">Or start from a city centre
        <select className="field" value={CITIES.some((c) => c.name === current) ? current! : ""} onChange={(e) => { const c = CITIES.find((x) => x.name === e.target.value); if (c) void save({ lat: c.lat, lng: c.lng, label: c.name }); }}>
          <option value="" disabled>Choose a city</option>{CITIES.map((c) => <option key={c.name} value={c.name}>{c.name}, {c.country}</option>)}
        </select></label>
      {note && <p role="alert" className="text-sm font-medium text-danger">{note}</p>}
      <p className="text-sm text-dim">We round your position to about 500 metres before saving it. Other people only see a rough distance.</p>
    </div>
  );
}
