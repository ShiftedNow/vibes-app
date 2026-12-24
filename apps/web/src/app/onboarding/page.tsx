"use client";
import { CONNECTION_TYPES, errorMessage, fieldErrors, GENDERS, profileSchema, type ConnectionType } from "@vibes/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "@/components/brand";
import { InterestPicker, LocationPicker, PhotoPicker } from "@/components/profile-fields";
import { Button, Chips, Field, toggleIn } from "@/components/ui";
import { useMe } from "@/lib/queries";
import { api, supabase } from "@/lib/supabase/client";

const STEPS = ["You", "What you like", "Where you are"];

export default function Onboarding() {
  const router = useRouter(), qc = useQueryClient(), me = useMe();
  const [chosen, setStep] = useState(0), [busy, setBusy] = useState(false), [errors, setErrors] = useState<Record<string, string>>({});
  const [f, setF] = useState({ display_name: "", birthdate: "", gender: "" });
  const [interests, setInterests] = useState<string[]>([]), [types, setTypes] = useState<ConnectionType[]>(["friends", "activities"]);
  const step = chosen === 0 && me.data ? 1 : chosen; // came back after saving step one
  const done = me.data?.location;
  // Someone who finished earlier has no business here
  useEffect(() => { if (done && chosen === 0) router.replace("/discover"); }, [done, chosen, router]);

  async function save(input: Parameters<ReturnType<typeof api>["saveProfile"]>[0], next: () => void) {
    setBusy(true); setErrors({});
    try { qc.setQueryData(["me"], await api().saveProfile(input)); next(); } catch (e) { setErrors({ form: errorMessage(e) }); }
    setBusy(false);
  }
  function first() {
    const r = profileSchema.required({ birthdate: true }).safeParse(f);
    if (!r.success) return setErrors(fieldErrors(r.error));
    void save(r.data, () => setStep(1));
  }
  const finish = () => { void qc.invalidateQueries(); router.replace("/now?welcome=1"); };

  return (
    <div className="mx-auto min-h-svh max-w-xl px-4 py-5">
      <header className="flex items-center justify-between"><Logo href="/onboarding" /><Button variant="ghost" size="sm" onClick={async () => { await supabase().auth.signOut(); qc.clear(); router.replace("/login"); }}>Sign out</Button></header>
      <ol className="mt-6 grid grid-cols-3 gap-2" aria-label="Progress">{STEPS.map((s, i) => <li key={s} aria-current={i === step ? "step" : undefined} className={`border-t-4 pt-2 text-sm font-semibold ${i <= step ? "border-hot text-ink" : "border-line text-dim"}`}>{s}</li>)}</ol>
      <main key={step} className="panel mt-6 grid animate-rise gap-6 p-6 sm:p-9">
        {errors.form && <p role="alert" className="rounded-xl bg-hot-soft px-4 py-3 font-medium text-danger">{errors.form}</p>}
        {step === 0 && <>
          <div><h1 className="text-[clamp(1.875rem,3.6vw,2.5rem)]">Nice to meet you</h1><p className="mt-3 text-mute">Three short steps, then you can set your first vibe.</p></div>
          <Field label="First name" error={errors.display_name}>{(p) => <input {...p} className="field" autoComplete="given-name" value={f.display_name} onChange={(e) => setF({ ...f, display_name: e.target.value })} />}</Field>
          <Field label="Date of birth" error={errors.birthdate} hint="People see your age, never your birthday. This cannot be changed later.">{(p) => <input {...p} type="date" className="field" autoComplete="bday" value={f.birthdate} onChange={(e) => setF({ ...f, birthdate: e.target.value })} />}</Field>
          <Field label="Gender (optional, only for you)" error={errors.gender}>{(p) => <input {...p} className="field" list="genders" maxLength={40} value={f.gender} onChange={(e) => setF({ ...f, gender: e.target.value })} />}</Field>
          <datalist id="genders">{GENDERS.map((g) => <option key={g} value={g} />)}</datalist>
          <Button size="lg" onClick={first} loading={busy}>Continue</Button>
        </>}
        {step === 1 && me.data && <>
          <h1 className="text-[clamp(1.875rem,3.6vw,2.5rem)]">What are you into, {me.data.display_name}?</h1>
          <PhotoPicker userId={me.data.id} name={me.data.display_name} path={me.data.photo_path} onChange={() => void qc.invalidateQueries({ queryKey: ["me"] })} />
          <div><h2 className="mb-3 text-2xl">Pick a few interests</h2><InterestPicker value={interests} onChange={setInterests} /></div>
          <div><h2 className="mb-3 text-2xl">I am here for</h2><Chips label="I am here for" options={CONNECTION_TYPES} value={types} onChange={(v) => setTypes(toggleIn(types, v))} /></div>
          <Button size="lg" loading={busy} disabled={!types.length} onClick={() => void save({ interests, connection_types: types }, () => setStep(2))}>Continue</Button>
        </>}
        {step === 2 && <>
          <div><h1 className="text-[clamp(1.875rem,3.6vw,2.5rem)]">Where are you?</h1><p className="mt-3 text-mute">Vibes only works with people close enough to meet.</p></div>
          <LocationPicker onSet={finish} />
          <Button variant="ghost" onClick={finish}>Skip for now</Button>
        </>}
      </main>
    </div>
  );
}
