import type { Metadata } from "next";
import {
  getAllDeskNotes,
  getDoctrineArticles,
  getSportsWithInsights,
} from "@/lib/insights/content";
import {
  PUBLIC_PRO_PATH_PREFIXES,
  isPublicProPath,
} from "@/lib/pro-public-paths";
import { SPORTS } from "@/lib/sports";

export const SITE_ORIGIN = "https://www.kosedge.com";
export const SITE_NAME = "Kos Edge Analytics";
export const SITE_TAGLINE = "Built on Data. Driven by Edge.";
export const DEFAULT_TITLE = `${SITE_NAME} — ${SITE_TAGLINE}`;
export const DEFAULT_DESCRIPTION =
  "Independent sports analytics desk: best-line shopping, model vs market, and a live Edge Board. Built on data. Driven by edge.";
export const DEFAULT_OG_IMAGE = "/brand/kosedge-logo.png";

/** Paths crawlers must not index. Trailing slash matches that prefix and children. */
export const ROBOTS_DISALLOW = [
  "/pro/",
  "/api/",
  "/auth/",
  "/dev/",
  "/wall-chart/",
] as const;

/** Public paths plus Pro docs that render without auth (longest-match beats /pro/). */
export const ROBOTS_ALLOW = ["/", ...PUBLIC_PRO_PATH_PREFIXES] as const;

/** Public marketing, legal, insights hubs, and live public boards. */
export const STATIC_PUBLIC_PATHS = [
  "/",
  "/about",
  "/methodology",
  "/disclaimer",
  "/privacy",
  "/terms",
  "/contact",
  "/support",
  "/pricing",
  "/insights",
  "/insights/doctrine",
  "/insights/sports",
  "/edge-board",
  "/odds",
] as const;

const RECORD_SPORTS = ["cfb", "nfl"] as const;

export type PublicSitemapEntry = {
  path: string;
  lastModified?: string;
  changeFrequency:
    | "always"
    | "hourly"
    | "daily"
    | "weekly"
    | "monthly"
    | "yearly"
    | "never";
  priority: number;
};

export function absoluteUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${SITE_ORIGIN}${normalized}`;
}

function brandedTitle(title: string): string {
  if (title.includes(SITE_NAME) || title.includes("KosEdge")) return title;
  return `${title} • ${SITE_NAME}`;
}

export function publicPageMetadata(opts: {
  title: string;
  description: string;
  path: string;
  index?: boolean;
}): Metadata {
  const url = absoluteUrl(opts.path);
  const index = opts.index !== false;
  const ogTitle = brandedTitle(opts.title);
  return {
    title: opts.path === "/" ? { absolute: opts.title } : opts.title,
    description: opts.description,
    alternates: { canonical: url },
    robots: index
      ? { index: true, follow: true }
      : { index: false, follow: false, nocache: true },
    openGraph: {
      type: "website",
      locale: "en_US",
      url,
      siteName: SITE_NAME,
      title: ogTitle,
      description: opts.description,
      images: [
        {
          url: DEFAULT_OG_IMAGE,
          alt: SITE_NAME,
        },
      ],
    },
    twitter: {
      card: "summary",
      title: ogTitle,
      description: opts.description,
      images: [DEFAULT_OG_IMAGE],
    },
  };
}

export function noIndexMetadata(opts: {
  title: string;
  description?: string;
}): Metadata {
  return {
    title: opts.title,
    description: opts.description,
    robots: { index: false, follow: false, nocache: true },
  };
}

export function organizationJsonLd(): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${SITE_ORIGIN}/#organization`,
        name: SITE_NAME,
        url: SITE_ORIGIN,
        logo: {
          "@type": "ImageObject",
          url: absoluteUrl(DEFAULT_OG_IMAGE),
        },
        description: DEFAULT_DESCRIPTION,
        slogan: SITE_TAGLINE,
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_ORIGIN}/#website`,
        url: SITE_ORIGIN,
        name: SITE_NAME,
        description: DEFAULT_DESCRIPTION,
        publisher: { "@id": `${SITE_ORIGIN}/#organization` },
        inLanguage: "en-US",
      },
    ],
  };
}

export function isDisallowedForIndex(pathname: string): boolean {
  const path = pathname.startsWith("/") ? pathname : `/${pathname}`;
  if (isPublicProPath(path)) return false;
  return ROBOTS_DISALLOW.some(
    (prefix) => path === prefix.slice(0, -1) || path.startsWith(prefix),
  );
}

export function buildPublicSitemap(): PublicSitemapEntry[] {
  const entries: PublicSitemapEntry[] = STATIC_PUBLIC_PATHS.map((path) => ({
    path,
    changeFrequency: path === "/" ? "daily" : "weekly",
    priority: path === "/" ? 1 : 0.7,
  }));

  for (const sport of SPORTS) {
    entries.push({
      path: `/edge-board/${sport.key}`,
      changeFrequency: "hourly",
      priority: 0.8,
    });
    entries.push({
      path: `/odds/${sport.key}`,
      changeFrequency: "hourly",
      priority: 0.6,
    });
  }

  for (const sport of RECORD_SPORTS) {
    entries.push({
      path: `/record/${sport}`,
      changeFrequency: "daily",
      priority: 0.5,
    });
  }

  for (const sport of getSportsWithInsights()) {
    entries.push({
      path: `/insights/sports/${sport.key}`,
      changeFrequency: "weekly",
      priority: 0.5,
    });
  }

  for (const article of getDoctrineArticles()) {
    entries.push({
      path: `/insights/doctrine/${article.slug}`,
      lastModified: article.updatedAt,
      changeFrequency: "monthly",
      priority: 0.55,
    });
  }

  for (const note of getAllDeskNotes()) {
    entries.push({
      path: `/insights/notes/${note.slug}`,
      lastModified: note.updatedAt,
      changeFrequency: "weekly",
      priority: note.tier === "free" ? 0.55 : 0.4,
    });
  }

  for (const path of PUBLIC_PRO_PATH_PREFIXES) {
    entries.push({
      path,
      changeFrequency: "weekly",
      priority: 0.45,
    });
  }

  const seen = new Set<string>();
  return entries.filter((entry) => {
    if (seen.has(entry.path) || isDisallowedForIndex(entry.path)) return false;
    seen.add(entry.path);
    return true;
  });
}
