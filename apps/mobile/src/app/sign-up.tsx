import { errorMessage, fieldErrors, signUpSchema } from "@vibes/shared";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { MailCheck } from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Button, Field, Problem, Screen, T } from "@/components/ui";
import { colors } from "@/lib/look";
import { SITE, supabase } from "@/lib/supabase";

export default function SignUp() {
  const router = useRouter(), [email, setEmail] = useState(""), [password, setPassword] = useState(""), [agree, setAgree] = useState(false), [errors, setErrors] = useState<Record<string, string>>({}), [busy, setBusy] = useState(false), [sent, setSent] = useState(false);
  async function submit() {
    const r = signUpSchema.safeParse({ email, password });
    if (!r.success || !agree) return setErrors({ ...(r.success ? {} : fieldErrors(r.error)), ...(agree ? {} : { agree: "Please confirm this to continue" }) });
    setBusy(true); setErrors({});
    const { data, error } = await supabase.auth.signUp(r.data);
    setBusy(false);
    if (error) setErrors({ form: errorMessage(error) }); else if (!data.session) setSent(true);
  }
  if (sent) return <Screen back><MailCheck size={34} color={colors.hot} /><T v="h1">Check your inbox</T><T>We sent a link to {email.trim()}. Open it to confirm your email, then come back here and sign in.</T><Button onPress={() => router.replace("/sign-in")}>I confirmed it, sign in</Button></Screen>;
  const link = (path: string, text: string) => <T style={{ textDecorationLine: "underline" }} accessibilityRole="link" onPress={() => { if (SITE) void WebBrowser.openBrowserAsync(SITE + path); }}>{text}</T>;
  return (
    <Screen back>
      <T v="h1">Find your people</T>
      <Problem text={errors.form} />
      <Field label="Email" value={email} onChangeText={setEmail} error={errors.email} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="username" />
      <Field label="Password" value={password} onChangeText={setPassword} error={errors.password} hint="At least 8 characters, with a letter and a number" secureTextEntry autoComplete="new-password" textContentType="newPassword" />
      <View style={{ flexDirection: "row", gap: 12 }}>
        <Pressable accessibilityRole="checkbox" accessibilityLabel="I am 18 or over, and I agree to the terms" accessibilityState={{ checked: agree }} aria-checked={agree} hitSlop={10} onPress={() => setAgree(!agree)} style={{ width: 28, height: 28, borderRadius: 9, borderWidth: 2, borderColor: agree ? colors.hotText : colors.dim, backgroundColor: agree ? colors.hotText : "#fff", alignItems: "center", justifyContent: "center" }}>{agree && <T color="#fff" style={{ lineHeight: 20 }}>✓</T>}</Pressable>
        <T style={{ flex: 1 }} color={colors.mute}>I am 18 or over, and I agree to the {link("/terms", "terms")}, {link("/privacy", "privacy notice")} and {link("/guidelines", "community guidelines")}.</T></View>
      {errors.agree && <T v="small" color={colors.danger}>{errors.agree}</T>}
      <Button loading={busy} onPress={() => void submit()}>Create account</Button>
    </Screen>
  );
}
