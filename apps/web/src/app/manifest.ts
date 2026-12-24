import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return { name: "Vibes", short_name: "Vibes", description: "What's your vibe? Meet people nearby who feel the same.", start_url: "/discover", display: "standalone",
    background_color: "#faf9f7", theme_color: "#faf9f7", icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }] };
}
