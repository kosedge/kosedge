import { notFound, redirect } from "next/navigation";
import { evaluateInsightForReaders } from "@/lib/insights/publishing/evaluate";
import { insightHref } from "@/lib/insights/publishing/evaluate";

/**
 * Legacy /insights/[slug] permalinks.
 * Canonical routes are /insights/doctrine/[slug] and /insights/notes/[slug].
 * Unpublished / uncleared slugs fail closed (404), they do not redirect.
 */
export default async function LegacyInsightSlugPage({
  params,
}: {
  params: Promise<{ slug: string }> | { slug: string };
}) {
  const resolved =
    params && typeof (params as Promise<unknown>).then === "function"
      ? await (params as Promise<{ slug: string }>)
      : (params as { slug: string });

  const { slug } = resolved;

  // Reserved section paths should never hit this dynamic route, but guard anyway.
  if (slug === "doctrine" || slug === "sports" || slug === "notes") {
    redirect(`/insights/${slug}`);
  }

  const view = evaluateInsightForReaders(slug, "anonymous");
  if (!view.ok) return notFound();
  redirect(insightHref(view.article));
}
