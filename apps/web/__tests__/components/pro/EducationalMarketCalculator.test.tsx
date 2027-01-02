import { beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import EducationalMarketCalculator from "@/components/pro/EducationalMarketCalculator";
import {
  EDUCATIONAL_CALCULATOR_LABEL,
  SAME_PRICE_COPY,
} from "@/lib/market-calculator";

describe("EducationalMarketCalculator", () => {
  // Prototype stores the last inputs in localStorage; start each case with no saved draft.
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("labels itself educational and starts with no invented prices", () => {
    render(<EducationalMarketCalculator sportLabel="NBA" />);
    expect(screen.getByTestId("educational-label")).toHaveTextContent(
      EDUCATIONAL_CALCULATOR_LABEL,
    );
    expect(screen.getByTestId("educational-market-calculator")).toHaveAttribute(
      "data-market",
      "spread",
    );
    expect(screen.getByTestId("two-book-compare-empty")).toBeInTheDocument();
    expect(screen.queryByTestId("two-book-compare")).not.toBeInTheDocument();
  });

  it("covers spread, total, and moneyline equally", async () => {
    const user = userEvent.setup();
    render(<EducationalMarketCalculator />);
    for (const name of ["Spread", "Total", "Moneyline"]) {
      await user.click(screen.getByRole("tab", { name }));
      expect(screen.getByRole("tab", { name })).toHaveAttribute(
        "aria-selected",
        "true",
      );
    }
  });

  it("computes vig removal for even -110/-110 and compares two books", async () => {
    const user = userEvent.setup();
    render(<EducationalMarketCalculator />);

    await user.type(screen.getByLabelText("Book A: Away spread price"), "-110");
    await user.type(screen.getByLabelText("Book A: Home spread price"), "-110");

    expect(screen.getByTestId("book-a-result")).toHaveTextContent("50.0%");
    expect(screen.getByTestId("book-a-result")).toHaveTextContent("4.76%");
    expect(screen.getByTestId("book-a-fair-a")).toHaveTextContent("+100");
    expect(screen.getByTestId("book-a-fair-b")).toHaveTextContent("+100");

    await user.type(screen.getByLabelText("Book B: Away spread price"), "+100");
    await user.type(screen.getByLabelText("Book B: Home spread price"), "-120");

    expect(await screen.findByTestId("two-book-compare")).toHaveTextContent(
      "Book B +100",
    );
    expect(screen.getByTestId("two-book-compare")).toHaveTextContent(
      "Book A -110",
    );
    expect(screen.getByTestId("margin-side-a")).toHaveTextContent(
      "2.4 pp implied",
    );
    expect(screen.getByTestId("margin-side-a")).not.toHaveTextContent(
      "American",
    );
    expect(screen.getByTestId("margin-side-b")).toHaveTextContent(
      "2.2 pp implied",
    );
    expect(screen.getByTestId("margin-side-b")).not.toHaveTextContent(
      "American",
    );
  });

  it("shows +100 versus -110 as implied-probability points, not +210 American", async () => {
    const user = userEvent.setup();
    render(<EducationalMarketCalculator />);
    await user.type(screen.getByLabelText("Book A: Away spread price"), "+100");
    await user.type(screen.getByLabelText("Book A: Home spread price"), "-110");
    await user.type(screen.getByLabelText("Book B: Away spread price"), "-110");
    await user.type(screen.getByLabelText("Book B: Home spread price"), "-110");
    const margin = await screen.findByTestId("margin-side-a");
    expect(margin).toHaveTextContent("2.4 pp implied");
    expect(margin).not.toHaveTextContent("American");
    expect(margin).not.toHaveTextContent("+210");
  });

  it("shows -110 versus -120 as implied-probability points, not an American gap", async () => {
    const user = userEvent.setup();
    render(<EducationalMarketCalculator />);
    await user.type(screen.getByLabelText("Book A: Away spread price"), "-110");
    await user.type(screen.getByLabelText("Book A: Home spread price"), "-110");
    await user.type(screen.getByLabelText("Book B: Away spread price"), "-120");
    await user.type(screen.getByLabelText("Book B: Home spread price"), "-110");
    const margin = await screen.findByTestId("margin-side-a");
    expect(margin).toHaveTextContent("2.2 pp implied");
    expect(margin).not.toHaveTextContent("American");
    expect(margin).not.toHaveTextContent("+10");
  });

  it("shows invalid-input copy instead of inventing a result", async () => {
    const user = userEvent.setup();
    render(<EducationalMarketCalculator />);
    await user.type(screen.getByLabelText("Book A: Away spread price"), "abc");
    await user.type(screen.getByLabelText("Book A: Home spread price"), "-110");
    expect(screen.getByTestId("book-a-invalid")).toHaveTextContent(
      /whole number/i,
    );
  });

  it("labels +100 versus -100 as Same price", async () => {
    const user = userEvent.setup();
    render(<EducationalMarketCalculator />);
    await user.type(screen.getByLabelText("Book A: Away spread price"), "+100");
    await user.type(screen.getByLabelText("Book A: Home spread price"), "-110");
    await user.type(screen.getByLabelText("Book B: Away spread price"), "-100");
    await user.type(screen.getByLabelText("Book B: Home spread price"), "-110");
    const compare = await screen.findByTestId("two-book-compare");
    expect(compare).toHaveTextContent(SAME_PRICE_COPY);
    expect(compare).not.toHaveTextContent("Book A +100");
    expect(compare).not.toHaveTextContent("Book B -100");
  });

  it("rejects mixed-sign American input instead of inventing a price", async () => {
    const user = userEvent.setup();
    render(<EducationalMarketCalculator />);
    await user.type(
      screen.getByLabelText("Book A: Away spread price"),
      "+-110",
    );
    await user.type(screen.getByLabelText("Book A: Home spread price"), "-110");
    expect(screen.getByTestId("book-a-invalid")).toHaveTextContent(
      /mix \+ and/i,
    );
  });
});
