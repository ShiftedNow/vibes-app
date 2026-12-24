import { Logo, Star } from "@/components/brand";
import Link from "next/link";
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto grid min-h-svh w-full max-w-6xl grid-rows-[auto_1fr_auto] gap-6 px-4 py-5">
      <header><Logo /></header>
      <main className="grid items-center gap-10 lg:grid-cols-[1.1fr_1fr]">
        <div className="hidden lg:block">
          <p className="mb-5 inline-flex items-center gap-2 rounded-full bg-white/70 px-4 py-2 font-semibold text-hot-text"><Star className="size-4" /> Less scrolling. More real-life connection.</p>
          <p className="font-serif text-7xl leading-none tracking-tight">What&apos;s your <em className="glow-text">vibe?</em></p>
          <p className="mt-5 max-w-[40ch] text-lg text-mute">Say what you feel like doing tonight, tomorrow or this weekend. Meet people nearby who feel the same.</p>
        </div>
        <div className="mx-auto w-full max-w-md animate-rise rounded-hero border border-line bg-card p-6 shadow-lift sm:p-9">{children}</div>
      </main>
      <footer className="flex flex-wrap justify-center gap-x-5 gap-y-1 text-sm text-mute"><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/guidelines">Community guidelines</Link></footer>
    </div>
  );
}
