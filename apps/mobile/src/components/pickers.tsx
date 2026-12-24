import { CITIES, errorMessage } from "@vibes/shared";
import { useQueryClient } from "@tanstack/react-query";
import { LocateFixed } from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Portrait } from "./people";
import { Button, Chips, Field, Sheet, T, toggleIn } from "./ui";
import { shareLocation } from "@/lib/location";
import { colors, shadow } from "@/lib/look";
import { choosePhoto } from "@/lib/photo";
import { useCatalog } from "@/lib/queries";
import { api } from "@/lib/supabase";
import { toast } from "@/lib/toast";

/** Phone location, or a city for people who would rather not share it. */
export function LocationPicker({ onSet }: { onSet?: () => void }) {
  const qc = useQueryClient(), [busy, setBusy] = useState(false), [note, setNote] = useState<string>(), [open, setOpen] = useState(false), [q, setQ] = useState("");
  async function run(job: () => Promise<unknown>) {
    setBusy(true); setNote(undefined);
    try { await job(); for (const k of ["me", "discover", "plans", "feed"]) void qc.invalidateQueries({ queryKey: [k] }); onSet?.(); }
    catch (e) { setNote((e as { code?: string }).code ? errorMessage(e) : e instanceof Error && /location/i.test(e.message) ? e.message : "We could not get your location. Try again, or pick a city."); }
    setBusy(false);
  }
  const cities = CITIES.filter((c) => `${c.name} ${c.country}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <View style={{ gap: 12 }}>
      <Button variant="dark" loading={busy} icon={(c) => <LocateFixed size={20} color={c} />} onPress={() => void run(shareLocation)}>Use my location</Button>
      <Button variant="outline" onPress={() => setOpen(true)}>Pick a city instead</Button>
      {note && <T v="small" color={colors.danger} accessibilityRole="alert">{note}</T>}
      <T v="small">We round your position to about 500 metres before saving it. Other people only see a rough distance.</T>
      <Sheet open={open} onClose={() => setOpen(false)} title="Pick a city" description="You start from the city centre.">
        <Field label="Search" value={q} onChangeText={setQ} autoCorrect={false} />
        {cities.map((c) => <Pressable key={c.name} accessibilityRole="button" accessibilityLabel={c.name} onPress={() => { setOpen(false); void run(() => api.setLocation({ lat: c.lat, lng: c.lng, label: c.name })); }} style={{ paddingVertical: 9 }}><T v="strong">{c.name}</T><T v="small">{c.country}</T></Pressable>)}
      </Sheet>
    </View>
  );
}
export function InterestPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const { data } = useCatalog();
  return <Chips label="Interests" options={(data?.interests ?? []).map((i) => ({ value: i.slug, label: i.name, emoji: i.emoji }))} value={value} onChange={(v) => (value.length >= 15 && !value.includes(v) ? toast("15 is the limit. Remove one first.") : onChange(toggleIn(value, v)))} />;
}
export function PhotoPicker({ person }: { person: { id: string; name: string; photo_path: string | null } }) {
  const qc = useQueryClient(), [busy, setBusy] = useState(false);
  async function pick() { setBusy(true); try { if (await choosePhoto(person.id)) await qc.invalidateQueries({ queryKey: ["me"] }); } catch (e) { toast(errorMessage(e)); } setBusy(false); }
  return (
    <View style={{ flexDirection: "row", gap: 18, alignItems: "center" }}>
      <Pressable accessibilityRole="button" accessibilityLabel={person.photo_path ? "Change your photo" : "Add a photo"} onPress={pick} style={[{ width: 112, height: 140, borderRadius: 26, borderWidth: 5, borderColor: "#fff", overflow: "hidden" }, shadow]}><Portrait person={person} letter={56} /></Pressable>
      <View style={{ flex: 1, gap: 8 }}><T v="strong">{person.photo_path ? "Looking good" : "Add a photo of you"}</T><T v="small">People say yes more often when they can see who they are meeting.</T><Button small variant="outline" loading={busy} onPress={pick} style={{ alignSelf: "flex-start" }}>{person.photo_path ? "Change photo" : "Choose a photo"}</Button></View>
    </View>
  );
}
