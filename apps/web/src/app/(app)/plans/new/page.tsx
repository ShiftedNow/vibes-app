import type { Metadata } from "next";
import { PlanForm } from "@/components/plan-form";
export const metadata: Metadata = { title: "Host a plan" };
export default function Page() { return <PlanForm />; }
