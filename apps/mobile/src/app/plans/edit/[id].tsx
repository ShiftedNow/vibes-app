import { Lock } from "lucide-react-native";
import { useLocalSearchParams } from "expo-router";
import { PlanForm } from "@/components/plan-form";
import { Empty, Loading, Screen } from "@/components/ui";
import { usePlan } from "@/lib/queries";
export default function EditPlan() {
  const { id } = useLocalSearchParams<{ id: string }>(), q = usePlan(id);
  if (q.isPending) return <Screen back><Loading /></Screen>;
  return q.data?.is_host ? <PlanForm plan={q.data} /> : <Screen back><Empty icon={Lock} title="Only the host can edit this" /></Screen>;
}
