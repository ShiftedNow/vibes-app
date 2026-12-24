import { CONNECTION_TYPES, errorMessage, fieldErrors, GENDERS, profileSchema, type ConnectionType } from "@vibes/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { InterestPicker } from "@/components/pickers";
import { Button, Chips, Field, Problem, Screen, T, toggleIn } from "@/components/ui";
import { WhenField } from "@/components/when-field";
import { api, supabase } from "@/lib/supabase";

const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const FIRST = new Date(2000, 0, 1, 12);
/** Two steps. Location and photo come after, inside the app, where the reason for them is clear. */
export default function Onboarding() {
  const qc = useQueryClient(), [step, setStep] = useState(0), [busy, setBusy] = useState(false), [errors, setErrors] = useState<Record<string, string>>({});
  const [name, setName] = useState(""), [born, setBorn] = useState(FIRST), [picked, setPicked] = useState(false), [gender, setGender] = useState("");
  const [interests, setInterests] = useState<string[]>([]), [types, setTypes] = useState<ConnectionType[]>(["friends", "activities"]);
  const input = { display_name: name, birthdate: day(born), gender };
  function next() {
    const r = profileSchema.required({ birthdate: true }).safeParse(input);
    const e = { ...(r.success ? {} : fieldErrors(r.error)), ...(picked ? {} : { birthdate: "Choose your date of birth" }) };
    setErrors(e); if (!Object.keys(e).length) setStep(1);
  }
  async function finish() {
    setBusy(true); setErrors({});
    try { qc.setQueryData(["me"], await api.saveProfile({ ...input, interests, connection_types: types })); } catch (e) { setErrors({ form: errorMessage(e) }); setBusy(false); }
  }
  return (
    <Screen right={<Button small variant="ghost" onPress={() => void supabase.auth.signOut({ scope: "local" })}>Sign out</Button>} title={`Step ${step + 1} of 2`}>
      <Problem text={errors.form} />
      {step === 0 ? <>
        <T v="h1">Nice to meet you</T>
        <Field label="First name" value={name} onChangeText={setName} error={errors.display_name} autoComplete="given-name" maxLength={40} />
        <WhenField dateOnly label="Date of birth" value={born} max={new Date()} min={new Date(1915, 0, 1)} onChange={(d) => { setBorn(d); setPicked(true); }} error={errors.birthdate} />
        <T v="small">People see your age, never your birthday. This cannot be changed later.</T>
        <T v="label">Gender (optional, only for you)</T><Chips label="Gender" options={GENDERS.map((g) => ({ value: g, label: g }))} value={gender as (typeof GENDERS)[number]} onChange={(g) => setGender(gender === g ? "" : g)} />
        <Button onPress={next}>Continue</Button></> : <>
        <T v="h1">What are you into, {name.trim()}?</T>
        <InterestPicker value={interests} onChange={setInterests} />
        <T v="h2">I am here for</T><Chips label="I am here for" options={CONNECTION_TYPES} value={types} onChange={(v) => setTypes(toggleIn(types, v))} />
        <Button loading={busy} disabled={!types.length} onPress={() => void finish()}>Start</Button><Button variant="ghost" onPress={() => setStep(0)}>Back</Button></>}
    </Screen>
  );
}
