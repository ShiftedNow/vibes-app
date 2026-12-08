"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase/client";

const TABS = [
  { href: "/now", label: "Vibe now" },
  { href: "/explore", label: "Explore" },
];

export function Nav() {
  const path = usePathname();
  const router = useRouter();
  async function signOut() {
    await supabase().auth.signOut();
    router.replace("/");
  }
  return (
    <nav className="nav glass">
      <Link href="/now" className="logo"><i />vibes</Link>
      <div className="tabs">
        {TABS.map((t) => (
          <Link key={t.href} href={t.href} aria-current={path.startsWith(t.href) ? "page" : undefined}>{t.label}</Link>
        ))}
        <Link href="/onboarding" aria-current={path.startsWith("/onboarding") ? "page" : undefined}>Profile</Link>
        <button type="button" onClick={signOut}>Sign out</button>
      </div>
    </nav>
  );
}
