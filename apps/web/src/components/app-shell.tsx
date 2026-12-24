"use client";
import { useQueryClient } from "@tanstack/react-query";
import { errorMessage, notificationPath, watchInbox, watchNotifications } from "@vibes/shared";
import { Bell, CalendarDays, Compass, MessageCircle, Sun, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect, useRef, type ReactNode } from "react";
import { toast } from "sonner";
import { Avatar } from "./avatar";
import { Logo, Star } from "./brand";
import { Button, Empty, Skeleton } from "./ui";
import { useMe, useMyVibes, useUnread } from "@/lib/queries";
import { api, supabase } from "@/lib/supabase/client";
import { cn, setAura } from "@/lib/utils";

const NAV = [
  { href: "/discover", label: "Discover", icon: Compass },
  { href: "/now", label: "Vibe now", icon: Sun },
  { href: "/plans", label: "Plans", icon: CalendarDays },
  { href: "/chats", label: "Chats", icon: MessageCircle },
  { href: "/profile", label: "Profile", icon: UserRound },
] as const;

const Count = ({ n, className }: { n: number; className?: string }) => (n > 0 ? <span className={cn("absolute grid h-4.5 min-w-4.5 place-items-center rounded-full border-2 border-white bg-hot-text px-1 text-[11px] leading-none font-bold text-white", className)}><span className="sr-only">, </span>{n > 99 ? "99+" : n}<span className="sr-only"> new</span></span> : null);

/** Keeps the whole app live: notifications, unread counts, presence and the glow of your current vibe. */
function useLive(userId?: string) {
  const qc = useQueryClient(), router = useRouter(), path = usePathname(), here = useRef(path);
  useEffect(() => { here.current = path; }, [path]);
  useEffect(() => {
    if (!userId) return;
    let stops: (() => void)[] = [], off = false;
    const refresh = (...keys: string[]) => keys.forEach((k) => void qc.invalidateQueries({ queryKey: [k] }));
    void supabase().realtime.setAuth().then(() => {
      if (off) return;
      stops = [
        watchNotifications(supabase(), userId, (n) => {
          refresh("unread", "notifications");
          if (n.read_at) return;
          if (n.type.startsWith("spark")) refresh("sparks", "conversations", "discover", "person");
          if (n.type.startsWith("plan")) refresh("plans", "my-plans", "plan", "feed", "conversations");
          if (n.type === "vibe_match") refresh("discover", "vibes", "feed");
          const to = notificationPath(n);
          if (here.current === to) return;
          toast(n.title, { id: n.type === "message" ? to : n.id, description: n.body ?? undefined, action: { label: "Open", onClick: () => router.push(to) } });
        }, () => refresh("unread")),
        watchInbox(supabase(), userId, () => refresh("conversations", "unread")),
      ];
    });
    const beat = () => { if (document.visibilityState === "visible") void api().touchPresence().catch(() => {}); };
    beat();
    const t = setInterval(beat, 120_000);
    document.addEventListener("visibilitychange", beat);
    return () => { off = true; stops.forEach((s) => s()); clearInterval(t); document.removeEventListener("visibilitychange", beat); };
  }, [userId, qc, router]);
}

export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter(), path = usePathname(), qc = useQueryClient();
  const me = useMe(), unread = useUnread().data, vibes = useMyVibes().data;
  const ready = !!me.data;
  useLive(me.data?.id);
  useEffect(() => { if (me.isSuccess && !me.data) router.replace("/onboarding"); }, [me.isSuccess, me.data, router]);
  const live = vibes?.find((v) => v.is_live) ?? vibes?.[0];
  useEffect(() => { if (path !== "/now") setAura(live?.color1 ?? "#ff4f79", live?.color2 ?? "#ff8a5b"); }, [live?.color1, live?.color2, path]);
  // Signing out in another tab signs this one out too
  useEffect(() => {
    const { data } = supabase().auth.onAuthStateChange((e) => { if (e === "SIGNED_OUT") { qc.clear(); router.replace("/login"); } });
    return () => data.subscription.unsubscribe();
  }, [qc, router]);

  const inChat = /^\/chats\/.+/.test(path);
  const active = (h: string) => path === h || path.startsWith(h + "/") || (h === "/discover" && path.startsWith("/people"));
  const badge = (h: string) => (h === "/chats" ? unread?.messages ?? 0 : 0);

  if (me.isError) return <main className="mx-auto max-w-lg p-4 pt-24"><Empty emoji="🌧️" title="We could not open Vibes" action={<><Button onClick={() => void me.refetch()}>Try again</Button><Button variant="outline" onClick={() => void supabase().auth.signOut()}>Sign out</Button></>}>{errorMessage(me.error)}</Empty></main>;
  const locked = me.data && me.data.status !== "active" && (me.data.status === "banned" || (me.data.suspended_until && new Date(me.data.suspended_until) > new Date()));

  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-ink focus:px-5 focus:py-3 focus:text-white">Skip to content</a>
      <header className={cn("sticky top-0 z-30 px-3 pt-3", inChat && "max-md:hidden")}>
        <div className="mx-auto flex max-w-[1240px] items-center gap-1 rounded-full border border-line bg-white/85 py-1.5 pr-1.5 pl-5 shadow-soft backdrop-blur-xl">
          <div className="mr-auto"><Logo href="/discover" /></div>
          <nav aria-label="Main" className="hidden gap-0.5 md:flex">
            {NAV.slice(0, 4).map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} aria-current={active(href) ? "page" : undefined} className={cn("relative flex min-h-11 items-center gap-2 rounded-full px-4 font-semibold transition", active(href) ? "bg-ink text-white" : "text-mute hover:text-ink")}>
                <Icon className="size-4.5" aria-hidden />{label}<Count n={badge(href)} className="top-0.5 right-0.5" /></Link>))}
          </nav>
          <Link href="/sparks" aria-label="Sparks" className={cn("relative grid size-11 place-items-center rounded-full transition hover:bg-ink/5", active("/sparks") ? "text-hot-text" : "text-mute")}><Star /><Count n={unread?.sparks ?? 0} className="top-0.5 right-0.5" /></Link>
          <Link href="/notifications" aria-label="Notifications" className={cn("relative grid size-11 place-items-center rounded-full transition hover:bg-ink/5", active("/notifications") ? "text-hot-text" : "text-mute")}><Bell className="size-5" /><Count n={unread?.notifications ?? 0} className="top-0.5 right-0.5" /></Link>
          {me.data && <Link href="/profile" aria-label="Your profile" className="hidden rounded-full md:block"><Avatar person={{ id: me.data.id, name: me.data.display_name, photo_path: me.data.photo_path }} /></Link>}
        </div>
      </header>
      <main id="main" className={cn("mx-auto w-full max-w-[1240px] px-3.5 pt-6 pb-32 sm:px-5 md:pb-20", inChat && "max-md:p-0")}>
        {locked ? <Empty emoji="⏸️" title="Your account is paused" action={<Button asChild variant="outline"><Link href="/guidelines">Community guidelines</Link></Button>}>
          {me.data!.suspended_until ? `Something you did broke the community guidelines. You can use Vibes again on ${new Date(me.data!.suspended_until).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}.` : "This account has been closed for breaking the community guidelines."}</Empty>
          : ready ? <Suspense>{children}</Suspense> : <div className="grid gap-5" role="status" aria-label="Loading"><Skeleton className="h-72" /><Skeleton className="h-40" /></div>}
      </main>
      <nav aria-label="Main" className={cn("fixed inset-x-2.5 bottom-[max(.6rem,env(safe-area-inset-bottom))] z-30 flex rounded-[1.65rem] border border-line bg-white/92 p-1.5 shadow-lift backdrop-blur-xl md:hidden", inChat && "hidden")}>
        {NAV.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} aria-current={active(href) ? "page" : undefined} className={cn("relative grid min-h-13 flex-1 place-content-center justify-items-center gap-0.5 rounded-[1.25rem] text-xs font-semibold transition", active(href) ? "bg-ink text-white" : "text-mute")}>
            <Icon className="size-5" aria-hidden />{label}<Count n={badge(href)} className="top-1 right-[calc(50%-1.5rem)]" /></Link>))}
      </nav>
    </>
  );
}
