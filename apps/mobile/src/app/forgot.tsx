import { emailSchema, errorMessage } from "@vibes/shared";
import { useState } from "react";
import { Button, Field, Screen, T } from "@/components/ui";
import { supabase } from "@/lib/supabase";

export default function Forgot() {
  const [email, setEmail] = useState(""), [error, setError] = useState<string>(), [busy, setBusy] = useState(false), [sent, setSent] = useState(false);
  async function submit() {
    const r = emailSchema.safeParse(email); if (!r.success) return setError(r.error.issues[0]!.message);
    setBusy(true); setError(undefined); const { error: e } = await supabase.auth.resetPasswordForEmail(r.data); setBusy(false);
    if (e) setError(errorMessage(e)); else setSent(true);
  }
  if (sent) return <Screen back><T v="h1">Check your inbox</T><T>If that email has an account, a link to choose a new password is on its way. Then come back here and sign in.</T></Screen>;
  return <Screen back><T v="h1">Reset your password</T><T>We will email you a link to choose a new one.</T><Field label="Email" value={email} onChangeText={setEmail} error={error} keyboardType="email-address" autoCapitalize="none" autoComplete="email" /><Button loading={busy} onPress={() => void submit()}>Send the link</Button></Screen>;
}
