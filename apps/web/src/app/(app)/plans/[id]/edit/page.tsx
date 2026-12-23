"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { PlanForm } from "@/components/plan-form";
import { Button, Empty, Skeleton } from "@/components/ui";
import { usePlan } from "@/lib/queries";
export default function Page() {
  const { id } = useParams<{ id: string }>(), q = usePlan(id);
  if (q.isPending) return <Skeleton className="h-96" />;
  if (!q.data?.is_host || q.data.status !== "scheduled") return <Empty title="You cannot edit this plan" action={<Button asChild><Link href="/plans">All plans</Link></Button>} />;
  return <PlanForm plan={q.data} />;
}
