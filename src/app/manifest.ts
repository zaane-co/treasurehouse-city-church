import type { MetadataRoute } from "next";
import { site } from "@/lib/site";

// Makes the member app installable to the home screen (roadmap 0.21, D1). It opens at /app, full
// screen with no browser bar. Icons come from scripts/make-app-icons.mjs.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/app",
    name: site.name,
    short_name: site.shortName,
    description: site.tagline,
    start_url: "/app",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#101b30",
    theme_color: "#101b30",
    categories: ["lifestyle", "education"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
