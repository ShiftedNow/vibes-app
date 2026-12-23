import { errorMessage, passwordSchema } from "@vibes/shared";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Button, Field, Screen, T } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { toast } from "@/lib/toast";
export default function Password() {
  const router = useRouter(), [password, setPassword] = useState(""), [error, setError] = useState<string>(), [busy, setBusy] = useState(false);
  async function submit() {
    const r = passwordSchema.safeParse(password); if (!r.success) return setError(r.error.issues[0]!.message);
    setBusy(true); setError(undefined); const { error: e } = await supabase.auth.updateUser({ password: r.data }); setBusy(false); if (e) return setError(errorMessage(e));
    await supabase.auth.signOut({ scope: "others" }); toast("Password changed. Other devices are signed out."); router.back();
  }
  return <Screen back><T v="h1">Choose a new password</T><Field label="New password" value={password} onChangeText={setPassword} error={error} hint="At least 8 characters, with a letter and a number" secureTextEntry autoComplete="new-password" textContentType="newPassword" /><Button loading={busy} onPress={() => void submit()}>Save password</Button></Screen>;
}
