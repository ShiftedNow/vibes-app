import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return { name: "Vibes", short_name: "Vibes", description: "What's your vibe? Meet people nearby who feel the same.", start_url: "/discover", display: "standalone",
    background_color: "#fbf6f2", theme_color: "#fbf6f2", icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }] };
}
