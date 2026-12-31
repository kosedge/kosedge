import type { MetadataRoute } from "next";
import { DEFAULT_DESCRIPTION, SITE_NAME, SITE_TAGLINE } from "@/lib/seo";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE_NAME,
    short_name: "Kos Edge",
    description: DEFAULT_DESCRIPTION,
    start_url: "/",
    display: "standalone",
    background_color: "#070a0f",
    theme_color: "#070a0f",
    lang: "en-US",
    icons: [
      {
        src: "/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
      {
        src: "/favicon.ico",
        sizes: "48x48",
        type: "image/x-icon",
      },
    ],
    categories: ["sports", "finance"],
    orientation: "portrait-primary",
    id: "/",
    // Tagline is brand chrome, not a second product name.
    shortcuts: [
      {
        name: "Edge Board",
        short_name: "Board",
        description: SITE_TAGLINE,
        url: "/edge-board",
      },
    ],
  };
}
