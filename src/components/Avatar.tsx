/* eslint-disable @next/next/no-img-element */
import { orb } from "@/lib/types";

export function Avatar({ name, src, c1, c2, size = 48 }: { name: string; src?: string | null; c1: string; c2: string; size?: number }) {
  return (
    <span className="av" style={{ width: size, height: size, fontSize: Math.round(size * 0.36), background: orb(c1, c2) }}>
      {src ? <img src={src} alt="" width={size} height={size} /> : name.slice(0, 1).toUpperCase()}
    </span>
  );
}
