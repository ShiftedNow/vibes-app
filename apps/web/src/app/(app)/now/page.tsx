"use client";
import { CONNECTION_TYPES, energyLabel, errorMessage, fieldErrors, plural, SLOTS, vibeSchema, vibeTimeLabel, vibeWindow, windowPreview, type Availability, type ConnectionType, type MyVibe, type Preset, type Slot } from "@vibes/shared";
import { ChevronDown, Pencil, X } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Faces } from "@/components/avatar";
import { AVAILABILITY } from "@/components/people";
import { Button, Chips, Field, SectionTitle, Slider, toggleIn } from "@/components/ui";
import { useAction, useCatalog, useDiscover, useMe, useMyVibes } from "@/lib/queries";
import { api } from "@/lib/supabase/client";
import { cn, setAura } from "@/lib/utils";

const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
const KEYS = [["vibes"], ["discover"], ["feed"], ["unread"]];

export default function VibeNow() {
  const me = useMe().data!, catalog = useCatalog().data, vibes = useMyVibes().data, near = useDiscover({}).data;
  const welcome = useSearchParams().get("welcome"), titleBox = useRef<HTMLInputElement>(null), top = useRef<HTMLElement>(null);
  const [preset, setPreset] = useState<Preset | null>(null), [custom, setCustom] = useState(false);
  const [title, setTitle] = useState(""), [category, setCategory] = useState("social"), [description, setDescription] = useState("");
  const [slot, setSlot] = useState<Slot>("tonight"), [times, setTimes] = useState({ from: "", to: "" });
  const [energy, setEnergy] = useState(50), [types, setTypes] = useState<ConnectionType[]>(me.connection_types);
  const [visibility, setVisibility] = useState<"nearby" | "connections">("nearby"), [availability, setAvailability] = useState<Availability>("available");
  const [more, setMore] = useState(false), [all, setAll] = useState(false), [errors, setErrors] = useState<Record<string, string>>({});

  const chosen = custom ? null : preset ?? catalog?.presets.find((p) => p.is_featured) ?? null;
  const cat = catalog?.categories.find((c) => c.slug === (chosen?.category ?? category));
  const c1 = cat?.color1 ?? "#ff4f79", c2 = cat?.color2 ?? "#ff8a5b";
  useEffect(() => setAura(c1, c2), [c1, c2]);
  const name = custom ? title.trim() || "Your own vibe" : chosen?.name ?? "";
  const preview = useMemo(() => { if (slot !== "custom") { const w = vibeWindow(slot); return windowPreview(w.start, w.end); }
    return times.to ? windowPreview(times.from ? new Date(times.from) : new Date(), new Date(times.to)) : "Choose a start and an end"; }, [slot, times]);
  const replaces = vibes?.find((v) => v.slot === slot), like = (near?.people ?? []).filter((p) => p.vibe.category === cat?.slug);

  const publish = useAction((v: Parameters<ReturnType<typeof api>["publishVibe"]>[0]) => api().publishVibe(v), {
    refresh: KEYS, quiet: true, onDone: (v) => { toast("Your vibe is out there", { description: `${v.title} · ${vibeTimeLabel(v)}` }); setDescription(""); },
  });
  function submit() {
    const iso = (s: string) => (s ? new Date(s).toISOString() : null);
    const r = vibeSchema.safeParse({ title: custom ? title : chosen?.name ?? "", category: cat?.slug ?? "", preset_id: chosen?.id ?? null, emoji: chosen?.emoji ?? cat?.emoji, description, energy, visibility, connection_types: types, availability, slot, starts_at: iso(times.from), ends_at: iso(times.to) });
    if (!r.success) return setErrors(fieldErrors(r.error));
    setErrors({});
    publish.mutate(r.data, { onError: (e) => setErrors({ form: errorMessage(e) }) });
  }
  function edit(v: MyVibe) {
    const p = catalog?.presets.find((x) => x.id === v.preset_id && x.name === v.title) ?? null;
    setPreset(p); setCustom(!p); setTitle(p ? "" : v.title); setCategory(v.category); setDescription(v.description ?? ""); setSlot(v.slot); setEnergy(v.energy);
    setTypes(v.connection_types); setVisibility(v.visibility); setAvailability(v.availability); setTimes({ from: local(new Date(v.starts_at)), to: local(new Date(v.ends_at)) }); setMore(true);
    top.current?.scrollIntoView({ behavior: "smooth" });
  }

  return (
    <>
      <section ref={top} className="grid scroll-mt-24 items-center gap-10 rounded-hero border border-line bg-card p-[clamp(1.25rem,4vw,3rem)] shadow-soft lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          {welcome && <p className="mb-4 inline-block rounded-full bg-hot-soft px-4 py-1.5 font-semibold text-hot-text">Welcome, {me.display_name}</p>}
          <h1 className="text-[clamp(3rem,6.8vw,5.5rem)] leading-[.98]">What&apos;s your <em className="glow-text">vibe?</em></h1>
          <p className="mt-4 mb-5 max-w-[46ch] text-lg text-mute">Pick a mood and when you are up for it. People nearby who feel the same will find you.</p>

          <div role="group" aria-label="Pick a vibe" className={cn("no-bar -mx-1 flex gap-2 px-1 pb-2", all ? "max-h-80 flex-wrap overflow-y-auto" : "overflow-x-auto")}>
            <VChip on={custom} c={[c1, c2]} emoji="✍️" onClick={() => { setCustom(true); setTimeout(() => titleBox.current?.focus()); }}>My own words</VChip>
            {(catalog?.presets ?? []).filter((p) => all || p.is_featured).map((p) => <VChip key={p.id} on={chosen?.id === p.id} c={[p.color1, p.color2]} emoji={p.emoji ?? catalog!.categories.find((c) => c.slug === p.category)?.emoji ?? "✨"} onClick={() => { setPreset(p); setCustom(false); }}>{p.name}</VChip>)}
          </div>
          <button type="button" onClick={() => setAll(!all)} className="mt-1 py-2 text-sm font-semibold text-hot-text">{all ? "Show fewer" : "See every vibe"}</button>

          <div className="mt-2 grid gap-4">
            {custom && <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Your vibe" error={errors.title}>{(p) => <input {...p} ref={titleBox} maxLength={60} className="field" placeholder="Poetry at midnight" value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>
              <Field label="Closest to" error={errors.category}>{(p) => <select {...p} className="field" value={category} onChange={(e) => setCategory(e.target.value)}>{catalog?.categories.map((c) => <option key={c.slug} value={c.slug}>{c.emoji} {c.name}</option>)}</select>}</Field></div>}
            <Field label="Say a little more (optional)" error={errors.description}>{(p) => <input {...p} maxLength={200} className="field" placeholder="Looking for a cosy place and good questions" value={description} onChange={(e) => setDescription(e.target.value)} />}</Field>
            <div><p className="mb-2 text-sm font-semibold text-mute">When</p>
              <Chips label="When" options={SLOTS} value={slot} onChange={setSlot} />
              {slot === "custom" && <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="From (empty means now)">{(p) => <input {...p} type="datetime-local" className="field" value={times.from} onChange={(e) => setTimes({ ...times, from: e.target.value })} />}</Field>
                <Field label="Until" error={errors.ends_at}>{(p) => <input {...p} type="datetime-local" className="field" value={times.to} onChange={(e) => setTimes({ ...times, to: e.target.value })} />}</Field></div>}
              <p className="mt-2 text-sm text-dim" data-testid="window">{preview}{replaces && `. Replaces “${replaces.title}”`}</p></div>

            <button type="button" aria-expanded={more} onClick={() => setMore(!more)} className="flex items-center gap-1.5 justify-self-start py-1 font-semibold text-mute">More options<ChevronDown className={cn("size-4 transition", more && "rotate-180")} /></button>
            {more && <div className="grid animate-rise gap-5 rounded-3xl bg-sunken p-5">
              <div><p className="flex justify-between text-sm font-semibold text-mute"><span>Energy</span><span className="text-ink">{energyLabel(energy)}</span></p><Slider label="Energy" min={0} max={100} step={5} value={energy} onChange={setEnergy} /></div>
              <div><p className="mb-2 text-sm font-semibold text-mute">Open to</p><Chips size="sm" label="Open to" options={CONNECTION_TYPES} value={types} onChange={(v) => setTypes(toggleIn(types, v))} />{errors.connection_types && <p role="alert" className="mt-1 text-sm text-danger">{errors.connection_types}</p>}</div>
              <div><p className="mb-2 text-sm font-semibold text-mute">Are you free to meet?</p><Chips size="sm" label="Are you free to meet?" options={AVAILABILITY} value={availability} onChange={setAvailability} /></div>
              <div><p className="mb-2 text-sm font-semibold text-mute">Who can see it</p><Chips size="sm" label="Who can see it" options={[{ value: "nearby", label: "People nearby" }, { value: "connections", label: "Only my connections" }]} value={visibility} onChange={setVisibility} /></div>
            </div>}
            {errors.form && <p role="alert" className="rounded-2xl bg-hot-soft px-4 py-3 font-medium text-danger">{errors.form}</p>}
            {!me.location && <p className="rounded-2xl bg-[#fff3cd] px-4 py-3 text-[#6b4e00]">Nobody nearby can find you until you <Link href="/discover" className="font-semibold underline">add your location</Link>.</p>}
            <Button size="lg" className="justify-self-start max-sm:w-full" loading={publish.isPending} onClick={submit}>{replaces ? "Update my vibe" : "Set my vibe"}</Button>
          </div>
        </div>

        <div className="grid justify-items-center gap-9 max-lg:order-first max-lg:hidden" aria-hidden>
          <div className="relative aspect-3/4 w-64">
            <span className="absolute inset-0 -translate-x-[38%] translate-y-[5%] scale-[.86] -rotate-11 rounded-[1.9rem] border-[6px] border-white shadow-lift" style={{ background: `linear-gradient(150deg, ${c1}, ${c2})`, opacity: .75 }} />
            <span className="absolute inset-0 translate-x-[38%] translate-y-[2%] scale-[.86] rotate-10 rounded-[1.9rem] border-[6px] border-white shadow-lift" style={{ background: `linear-gradient(210deg, ${c1}, ${c2})`, opacity: .75 }} />
            <div key={name + c1} className="absolute inset-0 flex animate-pop flex-col justify-between overflow-hidden rounded-[1.9rem] border-[6px] border-white p-5 text-white shadow-lift" style={{ background: `linear-gradient(to top, rgb(20 8 12 / .5), transparent 65%), linear-gradient(160deg, ${c1}, ${c2})` }}>
              <span className="self-start rounded-full bg-black/25 px-3 py-1 text-xs font-bold">{SLOTS.find((s) => s.value === slot)?.label}</span>
              <span className="absolute top-14 right-3 text-8xl opacity-90">{chosen?.emoji ?? cat?.emoji}</span>
              <span><span className="block font-serif text-4xl leading-[1.02] italic">{name}</span>{description && <span className="mt-2 line-clamp-3 block text-sm font-medium">{description}</span>}</span>
            </div>
          </div>
          {like.length > 0 && <p className="flex items-center gap-3 rounded-full bg-white py-1.5 pr-4 pl-1.5 text-sm font-semibold shadow-lift"><Faces people={like} max={3} />{plural(like.length, "person", "people")} nearby on this</p>}
        </div>
      </section>

      {vibes && vibes.length > 0 && <section className="mt-10"><SectionTitle aside="They disappear by themselves">Your <em>vibes</em></SectionTitle><div className="grid gap-4 md:grid-cols-2">{vibes.map((v) => <Mine key={v.id} v={v} onEdit={() => edit(v)} />)}</div></section>}
    </>
  );
}
function VChip({ on, c, emoji, children, onClick }: { on: boolean; c: [string, string]; emoji: string; children: React.ReactNode; onClick: () => void }) {
  return <button type="button" aria-pressed={on} onClick={onClick} className={cn("inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border py-1.5 pr-4 pl-1.5 text-[15px] font-semibold whitespace-nowrap transition active:scale-[.97]", on ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-[#e2d3cd]")}><i className="grid size-8 place-items-center rounded-full text-base not-italic" style={{ background: `linear-gradient(150deg, ${c[0]}, ${c[1]})` }}>{emoji}</i>{children}</button>;
}
function Mine({ v, onEdit }: { v: MyVibe; onEdit: () => void }) {
  const cancel = useAction(() => api().cancelVibe(v.id), { refresh: KEYS, done: "Vibe ended" }), set = useAction((a: Availability) => api().updateVibe(v.id, { availability: a }), { refresh: KEYS });
  return (
    <article className="panel overflow-hidden" aria-label={v.title}>
      <div className="flex items-start justify-between gap-3 p-5 text-white" style={{ background: `linear-gradient(rgb(20 8 12 / .28), rgb(20 8 12 / .28)), linear-gradient(120deg, ${v.color1}, ${v.color2})` }}>
        <div className="min-w-0"><span className="rounded-full bg-black/25 px-3 py-1 text-[13px] font-bold">{vibeTimeLabel(v)}</span><h3 className="mt-3 text-3xl italic">{v.emoji} {v.title}</h3>{v.description && <p className="mt-1 font-medium">{v.description}</p>}</div>
        <span className="flex gap-1"><button type="button" aria-label={`Edit ${v.title}`} onClick={onEdit} className="grid size-11 place-items-center rounded-full bg-black/25"><Pencil className="size-4" /></button><button type="button" aria-label={`End ${v.title}`} disabled={cancel.isPending} onClick={() => cancel.mutate(undefined)} className="grid size-11 place-items-center rounded-full bg-black/25"><X className="size-5" /></button></span>
      </div>
      <div className="grid gap-3 p-5"><Chips size="sm" label="Are you free?" options={AVAILABILITY} value={v.availability} onChange={(a) => set.mutate(a)} />
        <Link href="/discover" className="font-semibold text-hot-text">{v.match_count ? `${plural(v.match_count, "person", "people")} nearby feel the same →` : "See who is around →"}</Link></div>
    </article>
  );
}
