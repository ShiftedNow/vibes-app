"use client";
import { useQueryClient } from "@tanstack/react-query";
import { CONNECTION_TYPES, errorMessage, fieldErrors, GROUP_PREFERENCES, profileSchema, PROMPT_QUESTIONS, SOCIAL_STYLES } from "@vibes/shared";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { InterestPicker, PhotoPicker } from "@/components/profile-fields";
import { Button, Chips, Field, toggleIn } from "@/components/ui";
import { useMe } from "@/lib/queries";
import { api } from "@/lib/supabase/client";

export default function EditProfile() {
  const me = useMe().data!, qc = useQueryClient(), router = useRouter();
  const [f, setF] = useState(() => ({
    display_name: me.display_name, bio: me.bio ?? "", city: me.city ?? "", pronouns: me.pronouns ?? "", gender: me.gender ?? "", connection_types: me.connection_types, social_style: me.social_style, group_preference: me.group_preference,
    interests: me.interests, activities: me.favourite_activities.join(", "), prompts: [0, 1, 2].map((i) => me.prompts[i] ?? { question: PROMPT_QUESTIONS[i]!, answer: "" }),
  }));
  const [errors, setErrors] = useState<Record<string, string>>({}), [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  async function submit(e: FormEvent) {
    e.preventDefault();
    const { activities, prompts, ...rest } = f;
    const r = profileSchema.safeParse({ ...rest, prompts: prompts.filter((p) => p.answer.trim()), favourite_activities: activities.split(",").map((a) => a.trim()).filter(Boolean) });
    if (!r.success) return setErrors(fieldErrors(r.error));
    setBusy(true); setErrors({});
    try { qc.setQueryData(["me"], await api().saveProfile(r.data)); toast("Profile saved"); router.push("/profile"); } catch (x) { setErrors({ form: errorMessage(x) }); setBusy(false); }
  }
  return (
    <form onSubmit={submit} noValidate className="mx-auto grid max-w-2xl gap-6">
      <h1 className="text-[clamp(1.875rem,3.6vw,2.5rem)]">Your profile</h1>
      <div className="panel grid gap-6 p-6">
        <PhotoPicker userId={me.id} name={f.display_name} path={me.photo_path} onChange={() => void qc.invalidateQueries({ queryKey: ["me"] })} />
        <Field label="First name" error={errors.display_name}>{(p) => <input {...p} className="field" maxLength={40} value={f.display_name} onChange={(e) => set("display_name", e.target.value)} />}</Field>
        <Field label="About you" error={errors.bio} hint={`${300 - f.bio.length} characters left`}>{(p) => <textarea {...p} rows={4} className="field" maxLength={300} value={f.bio} onChange={(e) => set("bio", e.target.value)} />}</Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="City" error={errors.city}>{(p) => <input {...p} className="field" maxLength={60} value={f.city} onChange={(e) => set("city", e.target.value)} />}</Field>
          <Field label="Pronouns" error={errors.pronouns}>{(p) => <input {...p} className="field" maxLength={30} value={f.pronouns} onChange={(e) => set("pronouns", e.target.value)} />}</Field>
          <Field label="Gender" error={errors.gender} hint="Only you see this">{(p) => <input {...p} className="field" maxLength={40} value={f.gender} onChange={(e) => set("gender", e.target.value)} />}</Field></div>
      </div>
      <div className="panel grid gap-5 p-6"><h2 className="text-xl">Prompts</h2>{f.prompts.map((p, i) => (
        <div key={i} className="grid gap-2"><select aria-label={`Prompt ${i + 1}`} className="field font-semibold" value={p.question} onChange={(e) => set("prompts", f.prompts.map((x, j) => (j === i ? { ...x, question: e.target.value } : x)))}>{[...new Set([p.question, ...PROMPT_QUESTIONS])].map((q) => <option key={q}>{q}</option>)}</select>
          <input aria-label={`Answer ${i + 1}`} className="field" maxLength={160} placeholder="Leave empty to skip" value={p.answer} onChange={(e) => set("prompts", f.prompts.map((x, j) => (j === i ? { ...x, answer: e.target.value } : x)))} /></div>))}</div>
      <div className="panel grid gap-6 p-6">
        <div><h2 className="mb-3 text-xl">Interests</h2><InterestPicker value={f.interests} onChange={(v) => set("interests", v)} /></div>
        <Field label="Favourite activities" error={errors.favourite_activities} hint="Up to 8, with commas between them">{(p) => <input {...p} className="field" placeholder="Sunday markets, bouldering, pub quizzes" value={f.activities} onChange={(e) => set("activities", e.target.value)} />}</Field>
        <Part title="Here for" error={errors.connection_types}><Chips label="Here for" options={CONNECTION_TYPES} value={f.connection_types} onChange={(v) => set("connection_types", toggleIn(f.connection_types, v))} /></Part>
        <Part title="Social style"><Chips label="Social style" options={SOCIAL_STYLES} value={f.social_style} onChange={(v) => set("social_style", f.social_style === v ? null : v)} /></Part>
        <Part title="I prefer"><Chips label="Group size" options={GROUP_PREFERENCES} value={f.group_preference} onChange={(v) => set("group_preference", f.group_preference === v ? null : v)} /></Part>
      </div>
      {errors.form && <p role="alert" className="rounded-xl bg-hot-soft px-4 py-3 font-medium text-danger">{errors.form}</p>}
      <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => router.push("/profile")}>Back</Button><Button type="submit" size="lg" loading={busy}>Save</Button></div>
    </form>
  );
}
const Part = ({ title, error, children }: { title: string; error?: string; children: React.ReactNode }) => <div><p className="mb-2 text-sm font-semibold text-mute">{title}</p>{children}{error && <p role="alert" className="mt-1 text-sm text-danger">{error}</p>}</div>;
