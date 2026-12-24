"use client";
import { errorMessage, fieldErrors, planSchema, vibeWindow, type PlanDetail } from "@vibes/shared";
import { MapPinned } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Chips, Field, Skeleton, Slider, Switch } from "./ui";
import { CategoryLabel } from "./vibe-icon";
import { PLAN_KEYS, useAction, useCatalog, useMe } from "@/lib/queries";
import { api } from "@/lib/supabase/client";

const MapView = dynamic(() => import("./map-view"), { ssr: false, loading: () => <Skeleton className="h-80" /> });
const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
/** A sensible start for "tonight", "tomorrow" and "this weekend". */
function suggest(slot: "tonight" | "tomorrow" | "weekend") {
  const now = new Date(), w = vibeWindow(slot, now), d = new Date(w.start);
  if (slot === "tomorrow") d.setHours(18, 0, 0, 0);
  else if (d <= now) { d.setTime(now.getTime() + 3600_000); d.setMinutes(d.getMinutes() > 30 ? 60 : 30, 0, 0); }
  else if (slot === "tonight") d.setHours(19, 0, 0, 0);
  else { d.setDate(d.getDate() + 1); d.setHours(12, 0, 0, 0); }
  return local(d);
}

export function PlanForm({ plan }: { plan?: PlanDetail }) {
  const router = useRouter(), me = useMe().data!, catalog = useCatalog().data, params = useSearchParams();
  const [f, setF] = useState(() => ({
    title: plan?.title ?? "", description: plan?.description ?? "", category: plan?.category ?? params.get("category") ?? "social", starts: plan ? local(new Date(plan.starts_at)) : suggest("tonight"),
    hours: plan ? Math.max(0.5, (Date.parse(plan.ends_at) - Date.parse(plan.starts_at)) / 3600_000) : 2, area_label: plan?.area_label ?? me.location?.area_label ?? "",
    meeting_point: plan?.private?.meeting_point ?? "", meeting_notes: plan?.private?.meeting_notes ?? "", max_participants: plan?.max_participants ?? 6, approval_required: plan?.approval_required ?? true, visibility: plan?.visibility ?? "nearby",
  }));
  const [spot, setSpot] = useState<{ lat: number; lng: number } | null>(null), [map, setMap] = useState(false), [errors, setErrors] = useState<Record<string, string>>({});
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const save = useAction((v: ReturnType<typeof planSchema.parse>) => (plan ? api().updatePlan(plan.id, { title: v.title, description: v.description, starts_at: v.starts_at, ends_at: v.ends_at, area_label: v.area_label, meeting_point: v.meeting_point, meeting_notes: v.meeting_notes, max_participants: v.max_participants, approval_required: v.approval_required }) : api().createPlan(v)), {
    refresh: PLAN_KEYS, quiet: true, done: plan ? "Saved. Everyone going has been told if the time or place changed." : "Your plan is live", onDone: (p) => router.replace(`/plans/${p.id}`),
  });
  function submit(e: FormEvent) {
    e.preventDefault();
    const start = f.starts ? new Date(f.starts) : null;
    const r = planSchema.safeParse({ ...f, starts_at: start?.toISOString() ?? "", ends_at: start ? new Date(start.getTime() + f.hours * 3600_000).toISOString() : "", lat: spot?.lat ?? null, lng: spot?.lng ?? null });
    if (!r.success) return setErrors(fieldErrors(r.error));
    if (!plan && start! < new Date()) return setErrors({ starts_at: "Pick a time in the future" });
    setErrors({}); save.mutate(r.data, { onError: (x) => setErrors({ form: errorMessage(x) }) });
  }
  return (
    <form onSubmit={submit} noValidate className="mx-auto grid max-w-2xl gap-6">
      <h1 className="text-[clamp(1.875rem,3.6vw,2.5rem)]">{plan ? "Edit your plan" : "Host a plan"}</h1>
      <div className="panel grid gap-5 p-6">
        <Field label="What is the plan?" error={errors.title}>{(p) => <input {...p} className="field" maxLength={80} placeholder="Evening walk along the canal" value={f.title} onChange={(e) => set("title", e.target.value)} />}</Field>
        {!plan && <div><p className="mb-2 text-sm font-semibold text-mute">Vibe</p><Chips size="sm" label="Vibe" options={(catalog?.categories ?? []).map((c) => ({ value: c.slug, label: <CategoryLabel slug={c.slug} name={c.name} /> }))} value={f.category} onChange={(c) => set("category", c)} /></div>}
        <Field label="Tell people more (optional)" error={errors.description}>{(p) => <textarea {...p} rows={3} className="field" maxLength={1000} placeholder="Easy pace, about 4 km, ending near a good pub" value={f.description} onChange={(e) => set("description", e.target.value)} />}</Field>
      </div>
      <div className="panel grid gap-5 p-6">
        <h2 className="text-xl">When</h2>
        <div className="flex flex-wrap gap-2">{([["tonight", "Tonight"], ["tomorrow", "Tomorrow"], ["weekend", "This weekend"]] as const).map(([s, l]) => <Button key={s} variant="outline" size="sm" onClick={() => set("starts", suggest(s))}>{l}</Button>)}</div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Starts" error={errors.starts_at}>{(p) => <input {...p} type="datetime-local" className="field" value={f.starts} onChange={(e) => set("starts", e.target.value)} />}</Field>
          <Field label="How long" error={errors.ends_at}>{(p) => <select {...p} className="field" value={f.hours} onChange={(e) => set("hours", Number(e.target.value))}>{[...new Set([1, 2, 3, 4, 6, 8, 24, 48, 72, f.hours])].sort((a, b) => a - b).map((h) => <option key={h} value={h}>{h < 24 ? `${Math.round(h * 10) / 10} ${h === 1 ? "hour" : "hours"}` : `${h / 24} ${h === 24 ? "day" : "days"}`}</option>)}</select>}</Field></div>
      </div>
      <div className="panel grid gap-5 p-6">
        <h2 className="text-xl">Where</h2>
        <Field label="Area" error={errors.area_label} hint="Everyone nearby can see this">{(p) => <input {...p} className="field" maxLength={60} placeholder="Victoria Park" value={f.area_label} onChange={(e) => set("area_label", e.target.value)} />}</Field>
        {!plan && me.location && <div className="grid gap-3"><Button variant="outline" size="sm" className="justify-self-start" onClick={() => setMap(!map)}><MapPinned className="size-4" />{map ? "Hide the map" : spot ? "Change the area on the map" : "Choose the area on a map"}</Button>
          {map && <MapView center={me.location} radius={5} onPick={setSpot} picked={spot} />}<p className="text-sm text-dim">{spot ? "Using the area you picked." : "Without a pin, we use your own rough area."}</p></div>}
        <Field label="Exact meeting point" error={errors.meeting_point} hint="Private. Only people who are going see it.">{(p) => <input {...p} className="field" maxLength={200} placeholder="By the café at the west gate" value={f.meeting_point} onChange={(e) => set("meeting_point", e.target.value)} />}</Field>
        <Field label="Anything else they need (optional, private)" error={errors.meeting_notes}>{(p) => <input {...p} className="field" maxLength={500} placeholder="I will be in a red jacket" value={f.meeting_notes} onChange={(e) => set("meeting_notes", e.target.value)} />}</Field>
      </div>
      <div className="panel grid gap-4 p-6">
        <h2 className="text-xl">Who</h2>
        <div><p className="flex justify-between text-sm font-semibold text-mute"><span>Group size, with you</span><span className="text-ink" data-testid="size">{f.max_participants}</span></p><Slider label="Group size" min={2} max={50} value={f.max_participants} onChange={(v) => set("max_participants", v)} /></div>
        {!plan && <Chips size="sm" label="Who can find it" options={[{ value: "nearby", label: "People nearby" }, { value: "connections", label: "My connections" }, { value: "invite", label: "Only people I invite" }]} value={f.visibility} onChange={(v) => set("visibility", v)} />}
        <Switch label="I approve who joins" hint="You see each request first" checked={f.approval_required} onChange={(v) => set("approval_required", v)} />
      </div>
      {errors.form && <p role="alert" className="rounded-xl bg-hot-soft px-4 py-3 font-medium text-danger">{errors.form}</p>}
      <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => router.back()}>Back</Button><Button type="submit" size="lg" loading={save.isPending}>{plan ? "Save changes" : "Post my plan"}</Button></div>
    </form>
  );
}
