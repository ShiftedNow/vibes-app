"use client";
import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase/client";

export default function Home() {
  const router = useRouter();
  useEffect(() => {
    supabase().auth.getUser().then(({ data }) => { if (data.user) router.replace("/now"); });
  }, [router]);

  return (
    <main>
      <section className="panel glass hero">
        <div>
          <h1 className="big">What&apos;s your <em>vibe</em> now?</h1>
          <p className="kick">Any mood, any desire, in your own words. Set your vibe for the next hour, tonight or the weekend, and meet people nearby who feel the same.</p>
          <div className="seg" style={{ gap: 10 }}>
            <Link className="btn" href="/login">Start glowing</Link>
            <Link className="btn ghost" href="/login">I already have an account</Link>
          </div>
        </div>
        <div className="orbBox">
          <div className="orb" style={{ background: "radial-gradient(circle at 32% 28%, rgba(255,255,255,.85), #ff3d6e 30%, #7a1035 72%, #12060a)" }}>
            <div>Wine &amp; deep talk<small>Glowing · tonight</small></div>
          </div>
          <p className="sub">18+ only. Your exact location is never shown to anyone.</p>
        </div>
      </section>
    </main>
  );
}
