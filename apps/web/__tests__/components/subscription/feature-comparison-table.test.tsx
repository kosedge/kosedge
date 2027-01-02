import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import FeatureComparisonTable from "@/components/subscription/FeatureComparisonTable";
import {
  planCellLabel,
  SUBSCRIPTION_FEATURES,
  UPGRADE_LEARN_HREF,
} from "@/lib/config/subscription-value";

describe("FeatureComparisonTable", () => {
  it("renders every config row with the matching gate cells", () => {
    render(<FeatureComparisonTable showUpgrade={false} />);
    const table = screen.getByTestId("feature-comparison-table");
    for (const row of SUBSCRIPTION_FEATURES) {
      const tr = table.querySelector(`[data-feature-id="${row.id}"]`);
      expect(tr, row.id).toBeTruthy();
      expect(tr?.getAttribute("data-availability")).toBe(row.availability);
      const cells = tr!.querySelectorAll("[data-plan-cell]");
      expect(cells[0]).toHaveTextContent(planCellLabel(row.free));
      expect(cells[1]).toHaveTextContent(planCellLabel(row.pro));
      if (row.availability === "coming_soon") {
        expect(
          within(tr as HTMLElement).getByTestId(`coming-soon-${row.id}`),
        ).toHaveTextContent("Coming soon");
        expect(cells[1]).not.toHaveTextContent("Included");
      }
    }
  });

  it("does not mark Coming soon features as live Included on Pro", () => {
    render(<FeatureComparisonTable showUpgrade={false} />);
    const soon = SUBSCRIPTION_FEATURES.filter(
      (row) => row.availability === "coming_soon",
    );
    expect(soon.length).toBeGreaterThan(0);
    for (const row of soon) {
      const tr = screen
        .getByTestId("feature-comparison-table")
        .querySelector(`[data-feature-id="${row.id}"]`);
      const proCell = tr!.querySelectorAll("[data-plan-cell]")[1];
      expect(proCell.getAttribute("data-plan-cell")).not.toBe("included");
    }
  });

  it("puts a non-clickable coming-soon Pro label at the Free/Pro boundary", () => {
    render(<FeatureComparisonTable upgradeIntent="upgrade" />);
    const cta = screen.getByTestId("upgrade-cta");
    expect(cta).toHaveAttribute("data-cta-intent", "upgrade");
    const label = within(cta).getByText("Pro — coming soon");
    expect(label.closest("a")).toBeNull();
    expect(
      within(cta).queryByRole("link", { name: "Pro — coming soon" }),
    ).toBeNull();
    for (const link of within(cta).getAllByRole("link")) {
      expect(link.getAttribute("href") ?? "").not.toMatch(/signup|waitlist/i);
    }
  });

  it("featured-only still links learn CTAs at the comparison", () => {
    render(<FeatureComparisonTable featuredOnly upgradeIntent="learn" />);
    const cta = screen.getByTestId("upgrade-cta");
    expect(cta).toHaveAttribute("data-cta-intent", "learn");
    expect(
      within(cta).getByRole("link", { name: /free vs Pro/i }),
    ).toHaveAttribute("href", UPGRADE_LEARN_HREF);
  });
});
