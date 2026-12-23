import { errorMessage, fieldErrors, signInSchema } from "@vibes/shared";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Button, Field, Problem, Screen, T } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { toast } from "@/lib/toast";

export default function SignIn() {
  const router = useRouter(), [email, setEmail] = useState(""), [password, setPassword] = useState(""), [errors, setErrors] = useState<Record<string, string>>({}), [busy, setBusy] = useState(false), [unconfirmed, setUnconfirmed] = useState(false);
  async function submit() {
    const r = signInSchema.safeParse({ email, password });
    if (!r.success) return setErrors(fieldErrors(r.error));
    setBusy(true); setErrors({}); setUnconfirmed(false);
    const { error } = await supabase.auth.signInWithPassword(r.data);
    setBusy(false);
    if (error) { setUnconfirmed(/not confirmed/i.test(error.message)); setErrors({ form: errorMessage(error) }); }
  }
  const resend = async () => { const { error } = await supabase.auth.resend({ type: "signup", email: email.trim().toLowerCase() }); toast(error ? errorMessage(error) : "Sent. Check your inbox."); };
  return (
    <Screen back>
      <T v="h1">Welcome back</T>
      <Problem text={errors.form} />
      {unconfirmed && <Button small variant="outline" onPress={() => void resend()}>Send the email again</Button>}
      <Field label="Email" value={email} onChangeText={setEmail} error={errors.email} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="username" />
      <Field label="Password" value={password} onChangeText={setPassword} error={errors.password} secureTextEntry autoComplete="current-password" textContentType="password" onSubmitEditing={() => void submit()} />
      <Button loading={busy} onPress={() => void submit()}>Sign in</Button>
      <Button variant="ghost" onPress={() => router.push("/forgot")}>Forgot your password?</Button>
    </Screen>
  );
}
