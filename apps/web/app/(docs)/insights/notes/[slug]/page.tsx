import Link from "next/link";
import { notFound } from "next/navigation";
import InsightArticleView from "@/components/insights/InsightArticleView";
import { isEntitledProUser } from "@/lib/auth/pro";
import {
  canReadFullArticle,
  getAllDeskNotes,
  getDeskNoteBySlug,
  getRecentDeskNotes,
} from "@/lib/insights/content";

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
  const article = getDeskNoteBySlug(slug);
  if (!article) return { title: "Desk note" };
  return {
    title: `${article.title} — Insights`,
    description: article.bottomLine,
  };
}

export default async function DeskNotePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = getDeskNoteBySlug(slug);
  if (!article) return notFound();

  // Entitlement only — ignore OPEN_ACCESS_PREVIEW for Pro desk notes.
  const isPro = await isEntitledProUser();
  const locked = !canReadFullArticle(article, isPro);
  const archived = !getRecentDeskNotes(21).some((n) => n.slug === article.slug);

  return (
    <main className="mx-auto max-w-4xl px-5 py-12 sm:px-6 sm:py-14">
      <Link
        href="/insights"
        className="text-sm font-medium text-kos-text/60 hover:text-kos-gold"
      >
        ← Desk notes
      </Link>
      <div className="mt-8">
        {archived && (
          <p className="mx-auto mb-6 max-w-3xl rounded-xl border border-kos-gold/30 px-4 py-3 text-sm text-kos-text/75">
            Archived desk note. This note reflects the date shown below and is
            not a current update.
          </p>
        )}
        <InsightArticleView article={article} locked={locked} />
      </div>
    </main>
  );
}
