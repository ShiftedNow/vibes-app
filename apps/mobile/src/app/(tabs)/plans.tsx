import { plural, WHENS, type When } from "@vibes/shared";
import { useRouter } from "expo-router";
import { Plus } from "lucide-react-native";
import { useState } from "react";
import { LocationPicker } from "@/components/pickers";
import { PlanCard } from "@/components/plan-card";
import { Button, Card, Chips, Empty, Loading, Screen, SectionTitle, T } from "@/components/ui";
import { colors } from "@/lib/look";
import { useCatalog, useMyPlans, usePlans } from "@/lib/queries";

export default function Plans() {
  const router = useRouter(), [when, setWhen] = useState<When>("any"), [category, setCategory] = useState<string | null>(null), catalog = useCatalog().data;
  const near = usePlans({ when, category }), my = useMyPlans(), mine = my.data?.filter((p) => p.status === "scheduled") ?? [], others = near.data?.plans.filter((p) => !p.my_status || p.my_status === "left") ?? [];
  return (
    <Screen tab onRefresh={() => Promise.all([near.refetch(), my.refetch()])}>
      <T v="hero">Vibe <T v="hero" italic color="#ff5a6d">plans</T></T><T color={colors.mute}>Small groups doing real things near you.</T>
      <Button icon={(c) => <Plus size={20} color={c} />} onPress={() => router.push("/plans/new")}>Host a plan</Button>
      {mine.length > 0 && <><SectionTitle em="plans">Your</SectionTitle>{mine.map((p) => <PlanCard key={p.id} plan={p} />)}</>}
      <SectionTitle em="you" aside={near.data?.radius_km ? `${plural(others.length, "plan")} within ${near.data.radius_km} km` : undefined}>Near</SectionTitle>
      <Chips scroll label="When" options={WHENS.filter((w) => w.value !== "now")} value={when} onChange={setWhen} />
      <Chips scroll label="Kind of plan" options={(catalog?.categories ?? []).map((c) => ({ value: c.slug, label: c.name, emoji: c.emoji }))} value={category} onChange={(c) => setCategory(category === c ? null : c)} />
      {!near.data ? <Loading /> : near.data.needs_location ? <Card><T v="h2">Where are you?</T><LocationPicker /></Card> : others.length ? others.map((p) => <PlanCard key={p.id} plan={p} />) : <Empty emoji="📅" title="Nothing planned here yet">Host one, and we tell people nearby whose interests fit.</Empty>}
    </Screen>
  );
}
