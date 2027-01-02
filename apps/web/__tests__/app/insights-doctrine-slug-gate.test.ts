import { beforeEach, describe, expect, it, vi } from "vitest";
import { notFound } from "next/navigation";
import { CURRENT_PRO_INSIGHT_SLUGS } from "@/lib/insights/publishing";

const { default: DoctrineArticlePage } =
  await import("@/app/(docs)/insights/doctrine/[slug]/page");

describe("doctrine/[slug] is doctrine-only", () => {
  beforeEach(() => {
    vi.mocked(notFound).mockClear();
  });

  it.each([...CURRENT_PRO_INSIGHT_SLUGS])(
    "returns 404 for Pro slug %s",
    async (slug) => {
      const result = await DoctrineArticlePage({
        params: Promise.resolve({ slug }),
      });
      expect(notFound).toHaveBeenCalled();
      expect(result).toBeUndefined();
    },
  );
});
