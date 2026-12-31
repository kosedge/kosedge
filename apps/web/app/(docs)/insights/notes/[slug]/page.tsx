import Link from "next/link";
import { notFound } from "next/navigation";
import InsightArticleView from "@/components/insights/InsightArticleView";
import { getEntitledProAccessState } from "@/lib/auth/pro";
import { getAllDeskNotes } from "@/lib/insights/content";
import { insightAudienceFromProState } from "@/lib/insights/publishing/audience";
import { evaluateInsightForReaders } from "@/lib/insights/publishing/evaluate";
import { insightRouteMetadata } from "@/lib/insights/publishing/metadata";

export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return getAllDeskNotes().map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  // Crawlers are anonymous — never emit Pro bodies or current-looking expired copy.
  const view = evaluateInsightForReaders(slug, "anonymous");
  return insightRouteMetadata(view);
}

export default async function DeskNotePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const audience = insightAudienceFromProState(
    await getEntitledProAccessState(),
  );
  const view = evaluateInsightForReaders(slug, audience);
  if (!view.ok) return notFound();

  return (
    <main
      id="main-content"
      className="mx-auto max-w-4xl px-5 py-12 sm:px-6 sm:py-14"
    >
      <Link
        href="/insights"
        className="text-sm font-medium text-kos-text/60 hover:text-kos-gold"
      >
        ← This Week
      </Link>
      <div className="mt-8">
        <InsightArticleView
          article={view.article}
          locked={view.bodyRedacted}
          archived={view.visibility === "archived"}
          comingSoon={view.bodyWithheld}
        />
      </div>
    </main>
  );
}
