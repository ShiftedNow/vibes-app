"use client";
import { plural, WHENS, type When } from "@vibes/shared";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { PlanCard } from "@/components/plan-card";
import { LocationPicker } from "@/components/profile-fields";
import { Button, Chips, Empty, SectionTitle, Skeleton } from "@/components/ui";
import { useCatalog, useMyPlans, usePlans } from "@/lib/queries";

const DAYS = WHENS.filter((w) => w.value !== "now");
export default function Plans() {
  const [when, setWhen] = useState<When>("any"), [category, setCategory] = useState<string | null>(null);
  const catalog = useCatalog().data, { data } = usePlans({ when, category }), mine = useMyPlans().data?.filter((p) => p.status === "scheduled") ?? [];
  const others = data?.plans.filter((p) => !p.my_status || p.my_status === "left") ?? [];
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-[clamp(2.75rem,6vw,4.75rem)]">Vibe <em className="glow-text">plans</em></h1><p className="mt-2 text-lg text-mute">Small groups doing real things near you.</p></div>
        <Button asChild><Link href="/plans/new"><Plus className="size-5" />Host a plan</Link></Button></div>
      {mine.length > 0 && <><SectionTitle>Your <em>plans</em></SectionTitle><Grid>{mine.map((p) => <PlanCard key={p.id} plan={p} />)}</Grid></>}
      <SectionTitle aside={data?.radius_km ? `${plural(others.length, "plan")} within ${data.radius_km} km` : undefined}>Near <em>you</em></SectionTitle>
      <Chips label="When" options={DAYS} value={when} onChange={setWhen} className="no-bar -mx-3.5 flex-nowrap overflow-x-auto px-3.5 pb-1" />
      <Chips label="Kind of plan" size="sm" options={(catalog?.categories ?? []).map((c) => ({ value: c.slug, label: <><span aria-hidden>{c.emoji}</span>{c.name}</> }))} value={category} onChange={(c) => setCategory(category === c ? null : c)} className="no-bar -mx-3.5 mt-2 mb-5 flex-nowrap overflow-x-auto px-3.5 pb-1" />
      {!data ? <Grid><Skeleton className="h-52" /><Skeleton className="h-52" /></Grid> : data.needs_location ? <div className="panel max-w-lg p-7"><h3 className="mb-4 text-3xl">Where are you?</h3><LocationPicker /></div>
        : others.length ? <Grid>{others.map((p) => <PlanCard key={p.id} plan={p} />)}</Grid> : <Empty emoji="📅" title="Nothing planned here yet" action={<Button asChild><Link href="/plans/new">Host the first one</Link></Button>}>We tell people nearby whose interests fit when you post a plan.</Empty>}
    </>
  );
}
const Grid = ({ children }: { children: React.ReactNode }) => <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{children}</div>;
