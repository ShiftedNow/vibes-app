import Link from "next/link";
import { cn } from "@/lib/utils";

export const Star = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={cn("size-5", className)}><path d="M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2z" /></svg>
);
export const Logo = ({ href = "/" }: { href?: string }) => (
  <Link href={href} className="inline-flex items-center gap-2 font-serif text-[1.75rem] leading-none italic" aria-label="Vibes home">
    <span className="grid size-7 place-items-center rounded-full bg-(image:--grad) text-white shadow-[0_4px_12px_-2px_rgb(255_63_108_/_.6)]"><Star className="size-4" /></span>vibes
  </Link>
);
