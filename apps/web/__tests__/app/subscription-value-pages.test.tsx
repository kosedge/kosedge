import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import Home from "@/app/page";
import ProductPreview from "@/components/subscription/ProductPreview";
import { SAMPLE_DATA_LABEL } from "@/lib/config/subscription-value";

const redirect = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT ${url}`);
});
const isOpenAccessPreviewEnabled = vi.fn();
const isProUser = vi.fn();

vi.mock("next/navigation", async () => {
  const actual =
    await vi.importActual<typeof import("next/navigation")>("next/navigation");
  return {
    ...actual,
    redirect: (url: string) => redirect(url),
  };
});

vi.mock("@/lib/auth/pro", () => ({
  isOpenAccessPreviewEnabled: () => isOpenAccessPreviewEnabled(),
  isProUser: () => isProUser(),
}));

describe("subscription value surfaces", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    isOpenAccessPreviewEnabled.mockReturnValue(false);
    isProUser.mockResolvedValue(false);
  });

  it("home always renders the sample-data label and a comparison table", () => {
    render(<Home />);
    expect(screen.getByTestId("sample-data-label")).toHaveTextContent(
      SAMPLE_DATA_LABEL,
    );
    expect(screen.getByTestId("feature-comparison-table")).toBeInTheDocument();
    expect(screen.getByTestId("product-preview")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Free vs Pro" })).toHaveAttribute(
      "href",
      "/pricing#subscription-compare",
    );
  });

  it("pricing page always renders comparison, sample-data label, and upgrade CTA", async () => {
    const { default: PricingPage } = await import("@/app/pricing/page");
    const el = await PricingPage();
    render(el);
    expect(screen.getByTestId("feature-comparison-table")).toBeInTheDocument();
    const labels = screen.getAllByTestId("sample-data-label");
    expect(labels.length).toBeGreaterThanOrEqual(1);
    for (const label of labels) {
      expect(label).toHaveTextContent(SAMPLE_DATA_LABEL);
    }
    expect(screen.getAllByTestId("upgrade-cta").length).toBeGreaterThan(0);
  });

  it("ProductPreview cannot be rendered without the sample-data label", () => {
    const { rerender } = render(<ProductPreview />);
    expect(screen.getByTestId("sample-data-label")).toBeInTheDocument();
    rerender(<ProductPreview compact showUpgrade={false} />);
    expect(screen.getByTestId("sample-data-label")).toBeInTheDocument();
  });
});
