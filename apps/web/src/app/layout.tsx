import type { Metadata, Viewport } from "next";
import "@fontsource-variable/outfit";
import "@fontsource/dm-serif-display/400.css";
import "@fontsource/dm-serif-display/400-italic.css";
import "./globals.css";
import { Providers } from "@/components/providers";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: { default: "Vibes: what's your vibe?", template: "%s | Vibes" },
  description: "Vibes connects you with people nearby who feel like doing the same thing: tonight, tomorrow or this weekend.",
};
export const viewport: Viewport = { themeColor: "#fbf6f2", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body><div className="aura" aria-hidden /><Providers>{children}</Providers></body></html>;
}
