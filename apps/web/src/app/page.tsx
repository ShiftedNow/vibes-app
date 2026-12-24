import { EyeOff, Flag, Lock, Sun, UsersRound } from "lucide-react";
import Link from "next/link";
import { Logo, Star } from "@/components/brand";
import { Button } from "@/components/ui";
import { VibeTile } from "@/components/vibe-icon";

const EXAMPLES = [
  { t: "Coffee and conversation", w: "Next hour", c: "food-drink" },
  { t: "Live music, then dumplings", w: "Tonight", c: "night-out" },
  { t: "Talk through a startup idea", w: "Tomorrow", c: "ideas" },
  { t: "Long walk, no rush", w: "This weekend", c: "adventure" },
];
const STEPS = [
  { icon: Sun, t: "Set your vibe", d: "A walk, a gig, a chat about startups. Say it for the next hour, tonight, tomorrow or the weekend. It disappears by itself." },
  { icon: UsersRound, t: "See who feels the same", d: "People nearby with a similar vibe, best match first. Browse them as cards or on a map." },
  { icon: Star, t: "Send a spark, or join a plan", d: "A spark opens a chat when they say yes. Plans are small groups meeting in real places." },
];
const SAFETY = [
  { icon: EyeOff, t: "Your exact position stays private", d: "Other people only ever see a rough distance." },
  { icon: Lock, t: "Meeting points are for people who are going", d: "Everyone else sees the area, not the spot." },
  { icon: Flag, t: "Block and report from any profile", d: "Reports go to our team. The other person never learns who sent one." },
];
export default function Landing() {
  return (
    <>
      <header className="border-b border-line bg-white"><div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-4 sm:px-6"><Logo />
        <div className="flex gap-2"><Button asChild variant="ghost" size="sm"><Link href="/login">Sign in</Link></Button><Button asChild variant="dark" size="sm"><Link href="/register">Join</Link></Button></div></div></header>
      <main className="mx-auto max-w-[1200px] px-4 sm:px-6">
        <section className="grid items-center gap-12 py-[clamp(3rem,8vw,7rem)] lg:grid-cols-[1.15fr_1fr] lg:gap-20">
          <div className="animate-rise">
            <h1 className="text-[clamp(3rem,7.4vw,5.5rem)] leading-[.98] tracking-[-.045em]">What’s your vibe?</h1>
            <p className="mt-6 max-w-[40ch] text-[clamp(1.125rem,1.6vw,1.3rem)] text-mute">Meet people nearby who feel like doing the same thing. Tonight, tomorrow or this weekend.</p>
            <div className="mt-9 flex flex-wrap gap-3"><Button asChild size="lg"><Link href="/register">Set your first vibe</Link></Button><Button asChild size="lg" variant="outline"><Link href="/login">I have an account</Link></Button></div>
            <p className="mt-6 text-sm text-dim">For people aged 18 and over.</p>
          </div>
          <ul aria-label="Examples of vibes" className="grid gap-3">
            {EXAMPLES.map((x, i) => <li key={x.t} style={{ animationDelay: `${100 + i * 70}ms` }} className="panel flex animate-pop items-center gap-4 p-4 sm:p-5">
              <VibeTile category={x.c} className="size-12" /><span className="min-w-0"><b className="block text-lg leading-snug font-semibold tracking-tight">{x.t}</b><span className="text-[15px] text-mute">{x.w}</span></span></li>)}
          </ul>
        </section>
        <section className="border-t border-line py-[clamp(3rem,6vw,5rem)]"><h2 className="max-w-[18ch] text-[clamp(1.875rem,3.6vw,2.75rem)]">From a mood to a plan in a minute</h2>
          <div className="mt-10 grid gap-x-10 gap-y-9 md:grid-cols-3">{STEPS.map(({ icon: Icon, t, d }) => <div key={t}><Icon className="size-6 text-hot" aria-hidden /><h3 className="mt-4 text-xl">{t}</h3><p className="mt-2 text-mute">{d}</p></div>)}</div></section>
        <section className="grid gap-x-16 gap-y-8 border-t border-line py-[clamp(3rem,6vw,5rem)] lg:grid-cols-[1fr_1.3fr]"><h2 className="max-w-[14ch] text-[clamp(1.875rem,3.6vw,2.75rem)]">Built for meeting in real life</h2>
          <ul className="grid gap-6">{SAFETY.map(({ icon: Icon, t, d }) => <li key={t} className="flex gap-4"><span className="grid size-10 shrink-0 place-items-center rounded-xl border border-line bg-white"><Icon className="size-5" aria-hidden /></span><span><b className="font-semibold">{t}</b><span className="block text-mute">{d}</span></span></li>)}</ul></section>
        <section className="mb-16 flex flex-wrap items-center justify-between gap-6 rounded-hero bg-ink p-[clamp(1.75rem,5vw,3.5rem)] text-white"><h2 className="text-[clamp(1.75rem,3.6vw,2.75rem)]">Less scrolling. More real life.</h2><Button asChild size="lg" variant="white"><Link href="/register">Join Vibes</Link></Button></section>
      </main>
      <footer className="border-t border-line py-8"><div className="mx-auto flex max-w-[1200px] flex-wrap gap-x-6 gap-y-2 px-4 text-sm text-mute sm:px-6"><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/guidelines">Community guidelines</Link></div></footer>
    </>
  );
}
