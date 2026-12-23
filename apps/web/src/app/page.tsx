import Link from "next/link";
import { Logo, Star } from "@/components/brand";
import { Button } from "@/components/ui";

const EXAMPLES = [
  { t: "Coffee & conversation", w: "Next hour", c: ["#d98b4f", "#8c4a2f"], e: "☕" },
  { t: "Let's go out", w: "Tonight", c: ["#ff7a3d", "#ff3f8e"], e: "🪩" },
  { t: "Startup & business ideas", w: "Tomorrow", c: ["#4f7cff", "#1fb6a6"], e: "💡" },
  { t: "Want to explore", w: "This weekend", c: ["#ffae3d", "#f0533c"], e: "🧭" },
];
const STEPS = [
  ["Set your vibe", "A walk, a gig, a chat about startups. Say it for the next hour, tonight, tomorrow or the weekend. It disappears by itself."],
  ["See who feels the same", "People nearby with a similar vibe, best match first. You only ever see a rough distance, never where someone is."],
  ["Send a spark, or join a plan", "A spark opens a chat when they say yes. Plans are small groups in real places, with the exact spot shared only with people who are going."],
];
export default function Landing() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-5">
      <header className="flex items-center justify-between"><Logo /><div className="flex gap-2"><Button asChild variant="ghost" size="sm"><Link href="/login">Sign in</Link></Button><Button asChild variant="dark" size="sm"><Link href="/register">Join</Link></Button></div></header>
      <main>
        <section className="mt-8 grid items-center gap-12 rounded-hero border border-line bg-card p-[clamp(1.5rem,5vw,4rem)] shadow-soft lg:grid-cols-[1.25fr_1fr]">
          <div className="animate-rise">
            <h1 className="text-[clamp(3.25rem,8vw,6.25rem)] leading-[.95]">What&apos;s your <em className="glow-text">vibe?</em></h1>
            <p className="mt-6 max-w-[42ch] text-lg text-mute">Vibes connects you with people nearby who feel like doing the same thing. For tonight, tomorrow or this weekend.</p>
            <div className="mt-8 flex flex-wrap gap-3"><Button asChild size="lg"><Link href="/register">Set your first vibe</Link></Button><Button asChild size="lg" variant="outline"><Link href="/login">I have an account</Link></Button></div>
            <p className="mt-6 text-sm text-dim">For people aged 18 and over.</p>
          </div>
          <div className="grid grid-cols-2 gap-3 max-sm:gap-2" aria-label="Examples of vibes">
            {EXAMPLES.map((x, i) => <div key={x.t} style={{ background: `linear-gradient(to top, rgb(20 8 12 / .4), transparent 70%), linear-gradient(160deg, ${x.c[0]}, ${x.c[1]})`, animationDelay: `${120 + i * 90}ms` }} className={`flex aspect-4/5 animate-pop flex-col justify-between rounded-[1.75rem] border-[5px] border-white p-4 text-white shadow-lift ${i % 2 ? "translate-y-5" : ""}`}>
              <span className="self-start rounded-full bg-black/25 px-3 py-1 text-xs font-bold">{x.w}</span><span><span className="text-3xl" aria-hidden>{x.e}</span><span className="mt-1 block font-serif text-2xl leading-[1.05] italic">{x.t}</span></span></div>)}
          </div>
        </section>
        <section className="mt-16 grid gap-5 md:grid-cols-3">{STEPS.map(([t, d]) => <div key={t} className="panel p-7"><Star className="size-6 text-hot" /><h2 className="mt-4 text-3xl">{t}</h2><p className="mt-3 text-mute">{d}</p></div>)}</section>
        <section className="mt-16 mb-10 text-center"><h2 className="text-[clamp(2.25rem,5vw,3.75rem)]">Less scrolling. <em className="glow-text">More real life.</em></h2><Button asChild size="lg" className="mt-7"><Link href="/register">Join Vibes</Link></Button></section>
      </main>
      <footer className="flex flex-wrap justify-center gap-x-6 gap-y-2 border-t border-line py-7 text-sm text-mute"><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/guidelines">Community guidelines</Link></footer>
    </div>
  );
}
