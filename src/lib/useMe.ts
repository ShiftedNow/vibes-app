"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";

type State = { loading: true } | { loading: false; userId: string; email: string; profile: Profile | null };

/**
 * Loads the signed-in person and their profile.
 * Sends signed-out people to /login, and (unless allowNoProfile) people without a profile to /onboarding.
 */
export function useMe({ allowNoProfile = false } = {}) {
  const router = useRouter();
  const [state, setState] = useState<State>({ loading: true });

  useEffect(() => {
    let live = true;
    (async () => {
      const { data: { user } } = await supabase().auth.getUser();
      if (!user) return router.replace("/login");
      const { data: profile } = await supabase().from("profiles").select("*").eq("id", user.id).maybeSingle<Profile>();
      if (!profile && !allowNoProfile) return router.replace("/onboarding");
      if (live) setState({ loading: false, userId: user.id, email: user.email ?? "", profile });
    })();
    return () => { live = false; };
  }, [router, allowNoProfile]);

  return state;
}

export function photoUrl(path: string | null) {
  if (!path) return null;
  return supabase().storage.from("avatars").getPublicUrl(path).data.publicUrl;
}
