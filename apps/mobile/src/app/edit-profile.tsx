import { useQueryClient } from "@tanstack/react-query";
import { CONNECTION_TYPES, errorMessage, fieldErrors, GROUP_PREFERENCES, profileSchema, PROMPT_QUESTIONS, SOCIAL_STYLES } from "@vibes/shared";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { InterestPicker, PhotoPicker } from "@/components/pickers";
import { Button, Card, Chips, Field, Problem, Screen, Sheet, T, toggleIn } from "@/components/ui";
import { colors } from "@/lib/look";
import { useMe } from "@/lib/queries";
import { api } from "@/lib/supabase";
import { toast } from "@/lib/toast";

export default function EditProfile() {
  const me = useMe().data!, qc = useQueryClient(), router = useRouter();
  const [f, setF] = useState(() => ({ display_name: me.display_name, bio: me.bio ?? "", city: me.city ?? "", pronouns: me.pronouns ?? "", gender: me.gender ?? "", connection_types: me.connection_types, social_style: me.social_style, group_preference: me.group_preference, interests: me.interests, activities: me.favourite_activities.join(", "), prompts: [0, 1, 2].map((i) => me.prompts[i] ?? { question: PROMPT_QUESTIONS[i]!, answer: "" }) }));
  const [errors, setErrors] = useState<Record<string, string>>({}), [busy, setBusy] = useState(false), [asking, setAsking] = useState<number | null>(null);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v })), prompt = (i: number, x: Partial<{ question: string; answer: string }>) => set("prompts", f.prompts.map((p, j) => (j === i ? { ...p, ...x } : p)));
  async function submit() {
    const { activities, prompts, ...rest } = f, r = profileSchema.safeParse({ ...rest, prompts: prompts.filter((p) => p.answer.trim()), favourite_activities: activities.split(",").map((a) => a.trim()).filter(Boolean) });
    if (!r.success) return setErrors(fieldErrors(r.error));
    setBusy(true); setErrors({});
    try { qc.setQueryData(["me"], await api.saveProfile(r.data)); toast("Profile saved"); router.back(); } catch (e) { setErrors({ form: errorMessage(e) }); setBusy(false); }
  }
  return (
    <Screen back title="Your profile">
      <Card><PhotoPicker person={{ id: me.id, name: f.display_name || "?", photo_path: me.photo_path }} /><Field label="First name" value={f.display_name} onChangeText={(v) => set("display_name", v)} maxLength={40} error={errors.display_name} /><Field label="About you" value={f.bio} onChangeText={(v) => set("bio", v)} maxLength={300} multiline hint={`${300 - f.bio.length} characters left`} error={errors.bio} /><Field label="City" value={f.city} onChangeText={(v) => set("city", v)} maxLength={60} /><Field label="Pronouns" value={f.pronouns} onChangeText={(v) => set("pronouns", v)} maxLength={30} /><Field label="Gender" hint="Only you see this" value={f.gender} onChangeText={(v) => set("gender", v)} maxLength={40} /></Card>
      <Card><T v="h2">Prompts</T>{f.prompts.map((p, i) => <View key={i} style={{ gap: 6 }}><Pressable accessibilityRole="button" accessibilityLabel={`Change question: ${p.question}`} onPress={() => setAsking(i)}><T v="strong" color={colors.hotText}>{p.question}</T></Pressable><Field label={`Answer ${i + 1}`} value={p.answer} onChangeText={(v) => prompt(i, { answer: v })} maxLength={160} placeholder="Leave empty to skip" /></View>)}</Card>
      <Card><T v="h2">Interests</T><InterestPicker value={f.interests} onChange={(v) => set("interests", v)} /><Field label="Favourite activities" hint="Up to 8, with commas between them" value={f.activities} onChangeText={(v) => set("activities", v)} error={errors.favourite_activities} />
        <T v="label">Here for</T><Chips label="Here for" options={CONNECTION_TYPES} value={f.connection_types} onChange={(v) => set("connection_types", toggleIn(f.connection_types, v))} />{errors.connection_types && <T v="small" color={colors.danger}>{errors.connection_types}</T>}
        <T v="label">Social style</T><Chips label="Social style" options={SOCIAL_STYLES} value={f.social_style} onChange={(v) => set("social_style", f.social_style === v ? null : v)} /><T v="label">I prefer</T><Chips label="Group size" options={GROUP_PREFERENCES} value={f.group_preference} onChange={(v) => set("group_preference", f.group_preference === v ? null : v)} /></Card>
      <Problem text={errors.form} /><Button loading={busy} onPress={() => void submit()}>Save</Button>
      <Sheet open={asking !== null} onClose={() => setAsking(null)} title="Pick a question">{PROMPT_QUESTIONS.map((q) => <Button key={q} variant="outline" onPress={() => { prompt(asking!, { question: q }); setAsking(null); }}>{q}</Button>)}</Sheet>
    </Screen>
  );
}
