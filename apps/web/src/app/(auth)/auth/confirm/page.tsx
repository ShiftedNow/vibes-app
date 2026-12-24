import type { Metadata } from "next";
import { Suspense } from "react";
import { ConfirmLink } from "@/components/confirm-link";
export const metadata: Metadata = { title: "Confirming your link", referrer: "no-referrer" };
export default function Page() { return <Suspense><ConfirmLink /></Suspense>; }
