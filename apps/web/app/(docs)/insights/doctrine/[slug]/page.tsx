import Link from "next/link";
import { notFound } from "next/navigation";
import InsightArticleView from "@/components/insights/InsightArticleView";
import { getDoctrineArticles } from "@/lib/insights/content";
import { evaluateInsightForReaders } from "@/lib/insights/publishing/evaluate";
import { insightRouteMetadata } from "@/lib/insights/publishing/metadata";

export function generateStaticParams() {
  return getDoctrineArticles().map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const view = evaluateInsightForReaders(slug, "anonymous");
  return insightRouteMetadata(view);
}

export default async function DoctrineArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const view = evaluateInsightForReaders(slug, "anonymous");
  if (!view.ok) return notFound();

  return (
    <main
      id="main-content"
      className="mx-auto max-w-4xl px-5 py-12 sm:px-6 sm:py-14"
    >
      <Link
        href="/insights/doctrine"
        className="text-sm font-medium text-kos-text/60 hover:text-kos-gold"
      >
        ← Doctrine
      </Link>
      <div className="mt-8">
        <InsightArticleView
          article={view.article}
          archived={view.visibility === "archived"}
        />
      </div>
    </main>
  );
}
