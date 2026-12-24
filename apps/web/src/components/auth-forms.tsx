"use client";
import { emailSchema, errorMessage, fieldErrors, passwordSchema, signInSchema, signUpSchema } from "@vibes/shared";
import { KeyRound, MailCheck } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Field } from "./ui";
import { supabase } from "@/lib/supabase/client";
import { safeNext } from "@/lib/utils";

type Errors = Record<string, string>;
const Problem = ({ text }: { text?: string }) => (text ? <p role="alert" className="rounded-xl bg-hot-soft px-4 py-3 font-medium text-danger">{text}</p> : null);
const values = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>; };

function Google() {
  const [error, setError] = useState<string>();
  if (process.env.NEXT_PUBLIC_GOOGLE_SIGN_IN !== "true") return null;
  const go = async () => {
    const r = await supabase().auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${location.origin}/auth/callback` } });
    if (r.error) setError(errorMessage(r.error));
  };
  return <><div className="flex items-center gap-3 text-sm text-dim before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">or</div>
    <Button variant="outline" onClick={go} className="w-full">Continue with Google</Button><Problem text={error} /></>;
}

export function LoginForm() {
  const router = useRouter(), params = useSearchParams();
  const [errors, setErrors] = useState<Errors>({}), [busy, setBusy] = useState(false), [unconfirmed, setUnconfirmed] = useState<string>();
  async function submit(e: FormEvent<HTMLFormElement>) {
    const r = signInSchema.safeParse(values(e));
    if (!r.success) return setErrors(fieldErrors(r.error));
    setBusy(true); setErrors({}); setUnconfirmed(undefined);
    const { error } = await supabase().auth.signInWithPassword(r.data);
    if (error) { setBusy(false); if (/not confirmed/i.test(error.message)) setUnconfirmed(r.data.email); return setErrors({ form: errorMessage(error) }); }
    router.replace(safeNext(params.get("next"))); router.refresh();
  }
  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      <h1 className="text-3xl">Welcome back</h1>
      {params.get("error") === "oauth" && <Problem text="Google sign-in did not finish. Please try again." />}
      <Problem text={errors.form} />
      {unconfirmed && <Resend email={unconfirmed} />}
      <Field label="Email" error={errors.email}>{(p) => <input {...p} name="email" type="email" autoComplete="email" className="field" />}</Field>
      <Field label="Password" error={errors.password}>{(p) => <input {...p} name="password" type="password" autoComplete="current-password" className="field" />}</Field>
      <Button type="submit" loading={busy} size="lg">Sign in</Button>
      <Link href="/forgot-password" className="text-center font-semibold text-mute hover:text-ink">Forgot your password?</Link>
      <Google />
      <p className="text-center text-mute">New here? <Link href="/register" className="font-semibold text-hot-text">Create an account</Link></p>
    </form>
  );
}

function Resend({ email }: { email: string }) {
  const [note, setNote] = useState<string>();
  return <div className="text-center"><Button variant="outline" size="sm" onClick={async () => { const { error } = await supabase().auth.resend({ type: "signup", email }); setNote(error ? errorMessage(error) : "Sent. Check your inbox."); }}>Send the email again</Button>{note && <p role="status" className="mt-2 text-sm text-mute">{note}</p>}</div>;
}

export function RegisterForm() {
  const router = useRouter();
  const [errors, setErrors] = useState<Errors>({}), [busy, setBusy] = useState(false), [sentTo, setSentTo] = useState<string>();
  async function submit(e: FormEvent<HTMLFormElement>) {
    const v = values(e), r = signUpSchema.safeParse(v);
    const agree: Errors = v.agree ? {} : { agree: "Please confirm this to continue" };
    if (!r.success || !v.agree) return setErrors({ ...(r.success ? {} : fieldErrors(r.error)), ...agree });
    setBusy(true); setErrors({});
    const { data, error } = await supabase().auth.signUp(r.data);
    setBusy(false);
    if (error) return setErrors({ form: errorMessage(error) });
    if (data.session) return router.replace("/onboarding");
    setSentTo(r.data.email);
  }
  if (sentTo) return (
    <div className="grid gap-4 text-center"><span aria-hidden className="mx-auto grid size-12 place-items-center rounded-xl bg-sunken text-mute"><MailCheck className="size-5.5" /></span><h1 className="text-3xl">Check your inbox</h1>
      <p className="text-mute">We sent a link to <b className="text-ink">{sentTo}</b>. Open it to confirm your email and set up your profile.</p><Resend email={sentTo} />
      <Link href="/login" className="font-semibold text-hot-text">Back to sign in</Link></div>
  );
  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      <h1 className="text-3xl">Find your people</h1>
      <Problem text={errors.form} />
      <Field label="Email" error={errors.email}>{(p) => <input {...p} name="email" type="email" autoComplete="email" className="field" />}</Field>
      <Field label="Password" error={errors.password} hint="At least 8 characters, with a letter and a number">{(p) => <input {...p} name="password" type="password" autoComplete="new-password" className="field" />}</Field>
      <div><label className="flex items-start gap-3 text-[15px] text-mute"><input name="agree" type="checkbox" className="mt-1 size-5 shrink-0 accent-hot-text" /><span>I am 18 or over, and I agree to the <Link href="/terms" className="font-semibold text-ink underline">terms</Link>, <Link href="/privacy" className="font-semibold text-ink underline">privacy notice</Link> and <Link href="/guidelines" className="font-semibold text-ink underline">community guidelines</Link>.</span></label>
        {errors.agree && <p role="alert" className="mt-1 text-sm font-medium text-danger">{errors.agree}</p>}</div>
      <Button type="submit" loading={busy} size="lg">Create account</Button>
      <Google />
      <p className="text-center text-mute">Already have an account? <Link href="/login" className="font-semibold text-hot-text">Sign in</Link></p>
    </form>
  );
}

export function ForgotForm() {
  const [error, setError] = useState<string>(), [busy, setBusy] = useState(false), [sent, setSent] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    const r = emailSchema.safeParse(values(e).email);
    if (!r.success) return setError(r.error.issues[0]!.message);
    setBusy(true); setError(undefined);
    const { error } = await supabase().auth.resetPasswordForEmail(r.data);
    setBusy(false);
    if (error) return setError(errorMessage(error));
    setSent(true);
  }
  if (sent) return <div className="grid gap-4 text-center"><span aria-hidden className="mx-auto grid size-12 place-items-center rounded-xl bg-sunken text-mute"><KeyRound className="size-5.5" /></span><h1 className="text-3xl">Check your inbox</h1><p className="text-mute">If that email has an account, a link to choose a new password is on its way.</p><Link href="/login" className="font-semibold text-hot-text">Back to sign in</Link></div>;
  return (
    <form onSubmit={submit} noValidate className="grid gap-5"><h1 className="text-3xl">Reset your password</h1><p className="text-mute">We will email you a link to choose a new one.</p>
      <Field label="Email" error={error}>{(p) => <input {...p} name="email" type="email" autoComplete="email" className="field" />}</Field>
      <Button type="submit" loading={busy} size="lg">Send the link</Button><Link href="/login" className="text-center font-semibold text-mute">Back to sign in</Link></form>
  );
}

export function NewPasswordForm() {
  const router = useRouter();
  const [error, setError] = useState<string>(), [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    const r = passwordSchema.safeParse(values(e).password);
    if (!r.success) return setError(r.error.issues[0]!.message);
    setBusy(true); setError(undefined);
    const { error } = await supabase().auth.updateUser({ password: r.data });
    if (error) { setBusy(false); return setError(/session/i.test(error.message) ? "This link has expired. Ask for a new one." : errorMessage(error)); }
    // Anyone else signed in with the old password is signed out.
    await supabase().auth.signOut({ scope: "others" });
    router.replace("/discover");
  }
  return <form onSubmit={submit} noValidate className="grid gap-5"><h1 className="text-3xl">Choose a new password</h1>
    <Field label="New password" error={error} hint="At least 8 characters, with a letter and a number">{(p) => <input {...p} name="password" type="password" autoComplete="new-password" className="field" />}</Field>
    <Button type="submit" loading={busy} size="lg">Save password</Button></form>;
}
