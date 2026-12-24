import Link from "next/link";
import { Button } from "@/components/ui";
export default function Chats() {
  return <div className="panel grid h-full place-content-center justify-items-center gap-3 p-8 text-center"><span className="text-5xl" aria-hidden>💬</span><h2 className="text-3xl">Pick a chat</h2><p className="max-w-[36ch] text-mute">A chat opens when someone accepts a spark, or when you join a plan.</p><Button asChild className="mt-2"><Link href="/discover">Meet people</Link></Button></div>;
}
