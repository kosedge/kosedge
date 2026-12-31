import type { MetadataRoute } from "next";
import { absoluteUrl, buildPublicSitemap } from "@/lib/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  return buildPublicSitemap().map((entry) => ({
    url: absoluteUrl(entry.path),
    lastModified: entry.lastModified
      ? new Date(entry.lastModified)
      : new Date(),
    changeFrequency: entry.changeFrequency,
    priority: entry.priority,
  }));
}
