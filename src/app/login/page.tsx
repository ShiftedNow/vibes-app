"use client";
import { useState } from "react";
import { supabase } from "@/lib/supabase/client";

export default function Login() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setState("sending");
    const { error } = await supabase().auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) { setError(error.message); setState("idle"); } else setState("sent");
  }

  return (
    <main className="narrow">
      <div className="panel glass">
        <h1 style={{ fontSize: 52 }}>Sign in to <em>vibes</em></h1>
        {state === "sent" ? (
          <p className="kick">Check <b>{email}</b> for your sign-in link. You can close this tab.</p>
        ) : (
          <form className="form" onSubmit={send} style={{ marginTop: 18 }}>
            <p className="kick" style={{ margin: 0 }}>No password needed. We&apos;ll email you a link that signs you in.</p>
            <div>
              <label htmlFor="email">Email</label>
              <input id="email" className="field pill" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            {error && <p className="err">{error}</p>}
            <button className="btn" disabled={state === "sending"}>{state === "sending" ? "Sending…" : "Email me a link"}</button>
          </form>
        )}
      </div>
    </main>
  );
}
