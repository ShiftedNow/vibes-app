import { Logo } from "@/components/brand";
export default function InfoLayout({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-3xl px-4 py-5"><header><Logo /></header><main className="panel mt-6 mb-12 grid gap-4 p-[clamp(1.5rem,5vw,3rem)] text-[17px] text-mute [&_b]:text-ink [&_h1]:mb-2 [&_h1]:text-5xl [&_h1]:text-ink [&_h2]:mt-5 [&_h2]:text-2xl [&_h2]:text-ink [&_li]:ml-5 [&_li]:list-disc">{children}</main></div>;
}
