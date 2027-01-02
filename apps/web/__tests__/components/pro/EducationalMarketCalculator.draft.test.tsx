// LOCAL PROTOTYPE tests (Stream C rehearsal): calculator remembers last inputs in this browser only.
import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import EducationalMarketCalculator from "@/components/pro/EducationalMarketCalculator";
import {
  CALCULATOR_DRAFT_KEY,
  parseCalculatorDraft,
} from "@/lib/calculator-draft";

async function enterSpread(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Book A: Away spread price"), "-110");
  await user.type(screen.getByLabelText("Book A: Home spread price"), "-110");
  await user.type(screen.getByLabelText("Book B: Away spread price"), "+100");
  await user.type(screen.getByLabelText("Book B: Home spread price"), "-120");
}

describe("EducationalMarketCalculator draft memory (prototype)", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("saves inputs to localStorage and restores them on a later visit", async () => {
    const user = userEvent.setup();
    const first = render(<EducationalMarketCalculator />);
    await enterSpread(user);
    await waitFor(() =>
      expect(window.localStorage.getItem(CALCULATOR_DRAFT_KEY)).toBeTruthy(),
    );
    first.unmount();

    render(<EducationalMarketCalculator />);
    await waitFor(() =>
      expect(screen.getByLabelText("Book B: Away spread price")).toHaveValue(
        "+100",
      ),
    );
    expect(screen.getByLabelText("Book A: Away spread price")).toHaveValue(
      "-110",
    );
    expect(screen.getByTestId("two-book-compare")).toBeInTheDocument();
    expect(screen.getByTestId("calculator-draft-status")).toHaveTextContent(
      /Restored your last inputs/,
    );
  });

  it("restores the selected market (total)", async () => {
    const user = userEvent.setup();
    const first = render(<EducationalMarketCalculator />);
    await user.click(screen.getByRole("tab", { name: "Total" }));
    await user.type(screen.getByLabelText("Book A: Over price"), "-105");
    await waitFor(() =>
      expect(window.localStorage.getItem(CALCULATOR_DRAFT_KEY)).toContain(
        "total",
      ),
    );
    first.unmount();
    render(<EducationalMarketCalculator />);
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "Total" })).toHaveAttribute(
        "aria-selected",
        "true",
      ),
    );
    expect(screen.getByLabelText("Book A: Over price")).toHaveValue("-105");
  });

  it("clear control empties the fields and removes the saved draft", async () => {
    const user = userEvent.setup();
    render(<EducationalMarketCalculator />);
    await enterSpread(user);
    await waitFor(() =>
      expect(window.localStorage.getItem(CALCULATOR_DRAFT_KEY)).toBeTruthy(),
    );
    await user.click(screen.getByTestId("calculator-draft-clear"));
    expect(screen.getByLabelText("Book A: Away spread price")).toHaveValue("");
    expect(window.localStorage.getItem(CALCULATOR_DRAFT_KEY)).toBeNull();
    expect(screen.getByTestId("two-book-compare-empty")).toBeInTheDocument();
  });

  it("starts blank when nothing was saved, and ignores corrupt drafts", async () => {
    window.localStorage.setItem(CALCULATOR_DRAFT_KEY, "{not json");
    render(<EducationalMarketCalculator />);
    await waitFor(() =>
      expect(screen.getByTestId("calculator-draft-bar")).toBeInTheDocument(),
    );
    expect(screen.getByLabelText("Book A: Away spread price")).toHaveValue("");
    expect(parseCalculatorDraft("{not json")).toBeNull();
    expect(
      parseCalculatorDraft(
        JSON.stringify({ market: "spread", bookA: {}, bookB: {} }),
      ),
    ).toBeNull();
  });
});
