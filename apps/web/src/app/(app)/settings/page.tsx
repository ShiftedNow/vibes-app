"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { errorMessage, RADIUS_STEPS, timeAgo, type Preferences } from "@vibes/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { LocationPicker } from "@/components/profile-fields";
import { Button, Chips, Field, Sheet, Skeleton, Switch } from "@/components/ui";
import { useAction, useMe, usePreferences } from "@/lib/queries";
import { api, supabase } from "@/lib/supabase/client";

export default function Settings() {
  const me = useMe().data!, { data: p } = usePreferences(), qc = useQueryClient(), router = useRouter();
  const blocks = useQuery({ queryKey: ["blocks"], queryFn: () => api().blocks() }).data ?? [];
  const [leaving, setLeaving] = useState(false), [word, setWord] = useState(""), [busy, setBusy] = useState(false);
  const save = useAction((patch: Partial<Preferences>) => api().updatePreferences(me.id, patch), { refresh: [["preferences"], ["discover"], ["plans"]], quiet: false });
  const set = (patch: Partial<Preferences>) => { const old = p; qc.setQueryData(["preferences"], { ...p, ...patch }); save.mutate(patch, { onError: () => qc.setQueryData(["preferences"], old) }); };
  const unblock = useAction((id: string) => api().unblock(id), { refresh: [["blocks"], ["discover"], ["plans"], ["feed"]], done: "Unblocked" });
  const forget = useAction(() => api().clearLocation(), { refresh: [["me"], ["discover"], ["plans"], ["feed"]], done: "Location removed. Nobody nearby can find you now." });
  async function download() {
    try {
      const url = URL.createObjectURL(new Blob([JSON.stringify(await api().exportMyData(), null, 2)], { type: "application/json" }));
      Object.assign(document.createElement("a"), { href: url, download: "my-vibes-data.json" }).click(); URL.revokeObjectURL(url);
    } catch (e) { toast.error(errorMessage(e)); }
  }
  async function erase() {
    setBusy(true);
    try { await api().deleteAccount(me.id); await supabase().auth.signOut({ scope: "local" }).catch(() => {}); qc.clear(); router.replace("/login"); } catch (e) { toast.error(errorMessage(e)); setBusy(false); }
  }
  if (!p) return <Skeleton className="h-96" />;
  const Toggle = ({ k, label, hint }: { k: keyof Preferences; label: string; hint?: string }) => <Switch label={label} hint={hint} checked={p[k] as boolean} onChange={(v) => set({ [k]: v })} />;
  return (
    <div className="mx-auto grid max-w-2xl gap-6">
      <h1 className="text-[clamp(1.875rem,3.6vw,2.5rem)]">Settings</h1>
      <Part title="Who can find you">
        <div className="divide-y divide-line">{Toggle({ k: "discoverable", label: "Show me to people nearby", hint: "Off hides you and your vibes from everyone you are not connected with" })}{Toggle({ k: "show_distance", label: "Show my rough distance", hint: "Off also takes you off the map" })}{Toggle({ k: "show_online", label: "Show when I am online" })}</div>
        <p className="mt-4 mb-2 font-semibold">How far to look</p><Chips size="sm" label="How far to look" options={RADIUS_STEPS.map((r) => ({ value: String(r), label: `${r} km` }))} value={String(Number(p.radius_km))} onChange={(r) => set({ radius_km: Number(r) })} />
      </Part>
      <Part title="Location"><p className="mb-4 text-mute">{me.location ? <>{me.location.area_label ?? "Your rough area"}, updated {timeAgo(me.location.updated_at)}</> : "Not set"}</p><LocationPicker current={me.location?.area_label} onSet={() => toast("Location updated")} />{me.location && <Button variant="ghost" size="sm" className="mt-3" loading={forget.isPending} onClick={() => forget.mutate(undefined)}>Remove my location</Button>}</Part>
      <Part title="Tell me about"><div className="divide-y divide-line">{Toggle({ k: "notify_vibes", label: "People nearby with my vibe" })}{Toggle({ k: "notify_plans", label: "New plans that fit me" })}{Toggle({ k: "notify_plan_updates", label: "Changes to plans I am part of" })}{Toggle({ k: "notify_sparks", label: "Sparks and connections" })}{Toggle({ k: "notify_messages", label: "Messages" })}{Toggle({ k: "push_enabled", label: "Push notifications on my phone", hint: "Needs the Vibes mobile app" })}{Toggle({ k: "push_previews", label: "Show names and messages in push", hint: "Off only says that something new is waiting" })}</div></Part>
      <Part title="Blocked people">{blocks.length ? <ul className="grid gap-2">{blocks.map((b) => <li key={b.id} className="flex items-center justify-between"><span className="font-semibold">{b.name}</span><Button variant="outline" size="sm" onClick={() => unblock.mutate(b.id)}>Unblock</Button></li>)}</ul> : <p className="text-mute">Nobody.</p>}</Part>
      <Part title="Your account"><div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link href="/auth/reset-password">Change password</Link></Button><Button variant="outline" onClick={download}>Download my data</Button><Button variant="danger" onClick={() => setLeaving(true)}>Delete my account</Button></div>
        <p className="mt-5 flex flex-wrap gap-x-5 text-sm font-semibold text-mute"><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/guidelines">Community guidelines</Link></p></Part>
      <Sheet open={leaving} onOpenChange={setLeaving} title="Delete your account?" description="Your profile, photos, vibes, chats and connections are erased straight away. Plans you host are cancelled. This cannot be undone."><div className="grid gap-4"><Field label="Type DELETE to confirm">{(x) => <input {...x} className="field" autoComplete="off" value={word} onChange={(e) => setWord(e.target.value)} />}</Field><Button variant="danger" disabled={word !== "DELETE"} loading={busy} onClick={erase}>Delete everything</Button></div></Sheet>
    </div>
  );
}
const Part = ({ title, children }: { title: string; children: React.ReactNode }) => <section className="panel p-6"><h2 className="mb-3 text-xl">{title}</h2>{children}</section>;
