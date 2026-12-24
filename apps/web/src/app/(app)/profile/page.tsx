"use client";
import { ChevronRight, Pencil, Settings, ShieldCheck, Sun } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Portrait, Tag } from "@/components/avatar";
import { Star } from "@/components/brand";
import { interestName, Verified, VibeBanner } from "@/components/people";
import { Button } from "@/components/ui";
import { useCatalog, useMe, useMyVibes, useSparks } from "@/lib/queries";
import { supabase } from "@/lib/supabase/client";

export default function Profile() {
  const me = useMe().data!, catalog = useCatalog().data, vibes = useMyVibes().data ?? [], sparks = useSparks().data, router = useRouter(), qc = useQueryClient();
  const missing = [!me.photo_path && "a photo", !me.bio && "a few words about you", !me.prompts.length && "a prompt", !me.interests.length && "some interests"].filter(Boolean) as string[];
  return (
    <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
      <div className="relative aspect-4/5 overflow-hidden rounded-hero border-[6px] border-white shadow-lift max-lg:mx-auto max-lg:w-full max-lg:max-w-sm"><Portrait person={{ id: me.id, name: me.display_name, photo_path: me.photo_path }} letter="text-[13rem] opacity-50" />
        <Button asChild variant="white" className="absolute right-4 bottom-4"><Link href="/profile/edit"><Pencil className="size-4" />Edit</Link></Button></div>
      <div className="grid gap-5">
        <div><h1 className="flex items-center gap-3 text-6xl">{me.display_name} <span className="font-sans text-4xl font-medium text-mute">{me.age}</span><Verified on={me.verification === "verified"} /></h1>{(me.city || me.location?.area_label) && <p className="mt-2 text-lg text-mute">{me.city ?? me.location?.area_label}</p>}</div>
        {missing.length > 0 && <Link href="/profile/edit" className="rounded-3xl bg-hot-soft p-5 text-hot-text"><b className="font-semibold">Help people say yes</b><span className="block">Add {missing.length > 1 ? `${missing.slice(0, -1).join(", ")} and ${missing.at(-1)}` : missing[0]}.</span></Link>}
        {vibes.length ? vibes.map((v) => <VibeBanner key={v.id} vibe={v} />) : <Link href="/now" className="panel flex items-center gap-4 p-5 font-semibold"><Sun className="text-hot-text" />Set your vibe<ChevronRight className="ml-auto text-dim" /></Link>}
        {me.bio && <p className="panel p-5 text-lg whitespace-pre-line">{me.bio}</p>}
        {me.prompts.map((p) => <div key={p.question} className="panel p-5"><p className="font-semibold text-mute">{p.question}</p><p className="mt-1 font-serif text-3xl leading-tight italic">{p.answer}</p></div>)}
        {me.interests.length > 0 && <div className="panel flex flex-wrap gap-2 p-5">{me.interests.map((i) => <Tag key={i}>{interestName(catalog, i)}</Tag>)}</div>}
        <nav aria-label="Account" className="panel divide-y divide-line overflow-hidden">
          <Item href={`/people/${me.id}`} icon={<Star />}>See your profile as others do</Item>
          <Item href="/sparks" icon={<Star />}>Sparks and connections{!!sparks?.connections.length && <span className="font-normal text-dim"> {sparks.connections.length}</span>}</Item>
          <Item href="/settings" icon={<Settings className="size-5" />}>Settings, privacy and safety</Item>
          {me.role !== "member" && <Item href="/admin" icon={<ShieldCheck className="size-5" />}>Moderation</Item>}
        </nav>
        <Button variant="ghost" className="justify-self-start" onClick={async () => { await supabase().auth.signOut({ scope: "local" }); qc.clear(); router.replace("/login"); }}>Sign out</Button>
      </div>
    </div>
  );
}
const Item = ({ href, icon, children }: { href: string; icon: React.ReactNode; children: React.ReactNode }) => <Link href={href} className="flex min-h-15 items-center gap-4 px-5 font-semibold transition hover:bg-sunken"><span className="text-hot-text">{icon}</span><span>{children}</span><ChevronRight className="ml-auto size-5 text-dim" aria-hidden /></Link>;
