"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "./ui";
import { supabase } from "@/lib/supabase/client";

/** Email links land here. Checking the token in the browser means mail scanners that open links cannot use it up. */
export function ConfirmLink() {
  const router = useRouter(), params = useSearchParams();
  const token = params.get("token_hash"), type = params.get("type");
  const [failed, setFailed] = useState(false), started = useRef(false);
  const valid = !!token && (type === "email" || type === "recovery" || type === "email_change");
  useEffect(() => {
    if (!valid || started.current) return;
    started.current = true;
    void supabase().auth.verifyOtp({ token_hash: token!, type: type as "email" | "recovery" | "email_change" }).then(({ error }) => {
      if (error) return setFailed(true);
      router.replace(type === "recovery" ? "/auth/reset-password" : type === "email" ? "/onboarding" : "/settings");
    });
  }, [valid, token, type, router]);
  if (failed || !valid) return <div className="grid gap-4 text-center"><h1 className="text-4xl">This link has expired</h1><p className="text-mute">Links work once and for one hour. If you already used it, just sign in.</p>
    <Button asChild><Link href="/login">Sign in</Link></Button><Link href="/forgot-password" className="font-semibold text-mute">Reset your password instead</Link></div>;
  return <p role="status" className="py-10 text-center text-lg text-mute">One moment, checking your link...</p>;
}
