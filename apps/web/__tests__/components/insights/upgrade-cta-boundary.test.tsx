import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import InsightArticleView from "@/components/insights/InsightArticleView";
import InsightCard from "@/components/insights/InsightCard";
import { UPGRADE_LEARN_HREF } from "@/lib/config/subscription-value";
import type { InsightArticle } from "@/lib/insights/types";

const article: InsightArticle = {
  slug: "sample-desk-note",
  kind: "desk-note",
  tier: "pro",
  title: "Sample desk note",
  updatedAt: "2026-08-01",
  bottomLine: "Teaser only.",
  teaser: "Locked teaser.",
  keyPoints: ["One"],
  sections: [],
  whatToDo: [{ text: "Read Doctrine." }],
  sports: ["cfb"],
};

describe("Insights free/Pro boundary CTAs", () => {
  it("locked desk notes send visitors to the comparison, not a live pick", () => {
    render(<InsightArticleView article={article} locked />);
    const cta = screen.getByTestId("upgrade-cta");
    expect(cta.querySelector("a")).toHaveAttribute("href", UPGRADE_LEARN_HREF);
  });

  it("teaser cards use the shared upgrade CTA", () => {
    render(<InsightCard article={article} teaserOnly />);
    const cta = screen.getByTestId("upgrade-cta");
    expect(cta).toHaveAttribute("href", UPGRADE_LEARN_HREF);
  });

  it("archived notes show a not-current banner", () => {
    render(<InsightArticleView article={article} archived />);
    expect(
      screen.getByText("Archived — this note is not current desk copy."),
    ).toBeTruthy();
  });

  it("coming-soon Pro notes are neutral and do not show an upgrade CTA", () => {
    render(<InsightArticleView article={article} comingSoon />);
    expect(screen.getByTestId("pro-article-coming-soon").textContent).toBe(
      "Pro article coming soon",
    );
    expect(screen.queryByTestId("upgrade-cta")).toBeNull();
    expect(screen.queryByText("Key points")).toBeNull();
  });

  it("coming-soon cards list title and teaser without an upgrade CTA", () => {
    render(<InsightCard article={article} comingSoon />);
    expect(screen.getByText("Pro article coming soon")).toBeTruthy();
    expect(screen.queryByTestId("upgrade-cta")).toBeNull();
  });

  it("archived Pro notes show archived state without coming-soon copy", () => {
    render(<InsightArticleView article={article} archived comingSoon />);
    expect(
      screen.getByText("Archived — this note is not current desk copy."),
    ).toBeTruthy();
    expect(screen.queryByTestId("pro-article-coming-soon")).toBeNull();
    expect(screen.queryByText("Pro article coming soon")).toBeNull();
  });

  it("archived Pro cards show Archived without coming-soon copy", () => {
    render(<InsightCard article={article} archived comingSoon />);
    expect(screen.getByText("Archived")).toBeTruthy();
    expect(screen.queryByText("Pro article coming soon")).toBeNull();
    expect(screen.getByText("Preview →")).toBeTruthy();
    expect(screen.queryByText("Read →")).toBeNull();
  });

  it("never falls back to bottomLine when a withheld card has no teaser", () => {
    const leak = "UNIQUE_PRO_BOTTOM_LINE_MUST_NOT_LEAK_xyz";
    render(
      <InsightCard
        article={{ ...article, teaser: undefined, bottomLine: leak }}
        comingSoon
      />,
    );
    expect(screen.queryByText(leak)).toBeNull();
    expect(screen.queryByText("Pro article coming soon")).toBeTruthy();
  });

  it("never renders bottomLine on a withheld article view", () => {
    const leak = "UNIQUE_PRO_BOTTOM_LINE_MUST_NOT_LEAK_xyz";
    render(
      <InsightArticleView
        article={{ ...article, bottomLine: leak }}
        comingSoon
      />,
    );
    expect(screen.queryByText(leak)).toBeNull();
    expect(screen.queryByText("Bottom line")).toBeNull();
  });
});
