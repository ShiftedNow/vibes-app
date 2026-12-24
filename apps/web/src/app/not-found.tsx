import { Compass } from "lucide-react";
import Link from "next/link";
import { Button, Empty } from "@/components/ui";
export default function NotFound() {
  return <main className="mx-auto grid min-h-svh max-w-lg place-content-center p-4"><Empty icon={<Compass />} title="Nothing here" action={<Button asChild><Link href="/discover">Back to Vibes</Link></Button>}>This page has moved, or it was never here.</Empty></main>;
}
