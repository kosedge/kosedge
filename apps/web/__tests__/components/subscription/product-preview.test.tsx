import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import ProductPreview from "@/components/subscription/ProductPreview";
import {
  SAMPLE_DATA_DISCLAIMER,
  SAMPLE_DATA_LABEL,
  SAMPLE_PREVIEW_ROWS,
} from "@/lib/config/subscription-value";

const REAL_TEAM_DENYLIST = [
  "Patriots",
  "Chiefs",
  "Cowboys",
  "Eagles",
  "SMU",
  "FSU",
  "Alabama",
  "Ohio State",
  "Lakers",
  "Celtics",
];

describe("ProductPreview sample-data label", () => {
  it("always renders the Sample data label (default)", () => {
    render(<ProductPreview />);
    const labels = screen.getAllByTestId("sample-data-label");
    expect(labels.length).toBeGreaterThanOrEqual(1);
    for (const el of labels) {
      expect(el).toHaveTextContent(SAMPLE_DATA_LABEL);
    }
    expect(screen.getByTestId("product-preview").textContent).toContain(
      SAMPLE_DATA_DISCLAIMER,
    );
    expect(screen.getByTestId("product-preview").textContent).toContain(
      SAMPLE_DATA_LABEL,
    );
  });

  it("always renders the Sample data label when compact and upgrade is hidden", () => {
    render(<ProductPreview compact showUpgrade={false} />);
    expect(screen.getByTestId("sample-data-label")).toHaveTextContent(
      SAMPLE_DATA_LABEL,
    );
    expect(screen.getByTestId("product-preview").textContent).toContain(
      SAMPLE_DATA_LABEL,
    );
  });

  it("uses only fictional sample rows with no live picks or performance", () => {
    const blob = SAMPLE_PREVIEW_ROWS.map((row) => JSON.stringify(row)).join(
      " ",
    );
    expect(blob).not.toMatch(/\bPLAY\b/);
    expect(blob).not.toMatch(/\bLEAN\b/);
    expect(blob).not.toMatch(/\bROI\b/);
    expect(blob).not.toMatch(/\b\d+-\d+\b/);
    for (const name of REAL_TEAM_DENYLIST) {
      expect(blob).not.toContain(name);
    }
    render(<ProductPreview />);
    expect(screen.getByText("Sample State @ Demo Tech")).toBeInTheDocument();
  });

  it("hard-codes the sample-data label in the component source", () => {
    const src = readFileSync(
      path.join(process.cwd(), "components/subscription/ProductPreview.tsx"),
      "utf8",
    );
    expect(src).toContain("SAMPLE_DATA_LABEL");
    expect(src).toContain('data-testid="sample-data-label"');
    expect(src).not.toMatch(/hideLabel|hideSample|showLabel\s*=\s*false/);
  });
});
