import { errorMessage, fieldErrors, planSchema, vibeWindow, type PlanDetail } from "@vibes/shared";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Button, Card, Chips, Field, Problem, Row, Screen, Stepper, T, Toggle } from "./ui";
import { WhenField } from "./when-field";
import { PLAN_KEYS, useAction, useCatalog, useMe } from "@/lib/queries";
import { api } from "@/lib/supabase";

/** A sensible start for "tonight", "tomorrow" and "this weekend". Same rules as the website. */
export function suggest(slot: "tonight" | "tomorrow" | "weekend", now = new Date()): Date {
  const d = new Date(vibeWindow(slot, now).start);
  if (slot === "tomorrow") d.setHours(18, 0, 0, 0);
  else if (d <= now) { d.setTime(now.getTime() + 3600_000); d.setMinutes(d.getMinutes() > 30 ? 60 : 30, 0, 0); }
  else if (slot === "tonight") d.setHours(19, 0, 0, 0);
  else { d.setDate(d.getDate() + 1); d.setHours(12, 0, 0, 0); }
  return d;
}
const HOURS = [1, 2, 3, 4, 6, 8, 24, 48, 72];
export function PlanForm({ plan }: { plan?: PlanDetail }) {
  const router = useRouter(), me = useMe().data, catalog = useCatalog().data, length = plan ? (Date.parse(plan.ends_at) - Date.parse(plan.starts_at)) / 3600_000 : 2;
  const [f, setF] = useState(() => ({ title: plan?.title ?? "", description: plan?.description ?? "", category: plan?.category ?? "social", area_label: plan?.area_label ?? me?.location?.area_label ?? "", meeting_point: plan?.private?.meeting_point ?? "", meeting_notes: plan?.private?.meeting_notes ?? "", max_participants: plan?.max_participants ?? 6, approval_required: plan?.approval_required ?? true, visibility: plan?.visibility ?? ("nearby" as const) }));
  const [start, setStart] = useState(() => (plan ? new Date(plan.starts_at) : suggest("tonight"))), [hours, setHours] = useState(length), [errors, setErrors] = useState<Record<string, string>>({});
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const save = useAction(({ category, visibility, lat: _a, lng: _b, ...v }: ReturnType<typeof planSchema.parse>) => (plan ? api.updatePlan(plan.id, v) : api.createPlan({ ...v, category, visibility })), { refresh: PLAN_KEYS, done: plan ? "Saved" : "Your plan is live", onDone: (p) => (plan ? router.back() : router.replace(`/plans/${p.id}`)) });
  function submit() {
    const r = planSchema.safeParse({ ...f, starts_at: start.toISOString(), ends_at: new Date(start.getTime() + hours * 3600_000).toISOString() });
    if (!r.success) return setErrors(fieldErrors(r.error));
    if (!plan && start < new Date()) return setErrors({ starts_at: "Pick a time in the future" });
    setErrors({}); save.mutate(r.data, { onError: (e) => setErrors({ form: errorMessage(e) }) });
  }
  const span = (h: number) => (h < 24 ? `${Math.round(h * 10) / 10} ${h === 1 ? "hour" : "hours"}` : `${h / 24} ${h === 24 ? "day" : "days"}`);
  return (
    <Screen back title={plan ? "Edit your plan" : "Host a plan"}>
      <Card><Field label="What is the plan?" value={f.title} onChangeText={(v) => set("title", v)} maxLength={80} placeholder="Evening walk along the canal" error={errors.title} />
        {!plan && <><T v="label">Vibe</T><Chips label="Vibe" options={(catalog?.categories ?? []).map((c) => ({ value: c.slug, label: c.name, category: c.slug }))} value={f.category} onChange={(c) => set("category", c)} /></>}
        <Field label="Tell people more (optional)" value={f.description} onChangeText={(v) => set("description", v)} maxLength={1000} multiline placeholder="Easy pace, ending near a good pub" error={errors.description} /></Card>
      <Card><T v="h2">When</T><Row>{([["tonight", "Tonight"], ["tomorrow", "Tomorrow"], ["weekend", "This weekend"]] as const).map(([k, l]) => <Button key={k} small variant="outline" onPress={() => setStart(suggest(k))}>{l}</Button>)}</Row>
        <WhenField label="Starts" value={start} min={new Date()} onChange={setStart} error={errors.starts_at} />
        <T v="label">How long</T><Chips scroll label="How long" options={[...new Set([...HOURS, hours])].sort((a, b) => a - b).map((h) => ({ value: String(h), label: span(h) }))} value={String(hours)} onChange={(h) => setHours(Number(h))} />{errors.ends_at && <Problem text={errors.ends_at} />}</Card>
      <Card><T v="h2">Where</T><Field label="Area" value={f.area_label} onChangeText={(v) => set("area_label", v)} maxLength={60} placeholder="Victoria Park" hint={plan ? "Everyone nearby can see this" : "Everyone nearby can see this. On the map we use your own rough area."} error={errors.area_label} />
        <Field label="Exact meeting point" value={f.meeting_point} onChangeText={(v) => set("meeting_point", v)} maxLength={200} placeholder="By the café at the west gate" hint="Private. Only people who are going see it." error={errors.meeting_point} />
        <Field label="Anything else they need (optional, private)" value={f.meeting_notes} onChangeText={(v) => set("meeting_notes", v)} maxLength={500} placeholder="I will be in a red jacket" /></Card>
      <Card><T v="h2">Who</T><Stepper label="Group size, with you" value={f.max_participants} min={2} max={50} onChange={(v) => set("max_participants", v)} />
        {!plan && <Chips label="Who can find it" options={[{ value: "nearby", label: "People nearby" }, { value: "connections", label: "My connections" }, { value: "invite", label: "Only people I invite" }]} value={f.visibility} onChange={(v) => set("visibility", v)} />}
        <Toggle label="I approve who joins" hint="You see each request first" value={f.approval_required} onChange={(v) => set("approval_required", v)} /></Card>
      <Problem text={errors.form ?? (Object.keys(errors).length ? "Check the fields marked in red." : undefined)} />
      <Button loading={save.isPending} onPress={submit}>{plan ? "Save changes" : "Post my plan"}</Button>
    </Screen>
  );
}
