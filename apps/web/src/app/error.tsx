"use client";
import { CloudOff } from "lucide-react";
import { Button, Empty } from "@/components/ui";
export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  return <main className="mx-auto grid min-h-svh max-w-lg place-content-center p-4">
    <Empty icon={<CloudOff />} title="That did not work" action={<Button onClick={reset}>Try again</Button>}>{/Missing NEXT_PUBLIC/.test(error.message) ? error.message : "Something broke on our side. Your vibes, chats and plans are safe."}</Empty></main>;
}
