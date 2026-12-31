import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ProOnboardingFlow from "@/components/pro/dashboard/ProOnboardingFlow";

describe("ProOnboardingFlow", () => {
  it("requires a sport before continuing", async () => {
    const user = userEvent.setup();
    render(<ProOnboardingFlow />);
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Pick at least one sport.",
    );
  });

  it("walks sports → odds → timezone and saves", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(<ProOnboardingFlow onSave={onSave} />);

    await user.click(screen.getByRole("checkbox", { name: "NBA" }));
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByText(/Step 2 of 3/)).toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: /Decimal/i }));
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByText(/Step 3 of 3/)).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/Kickoff times/i), [
      "America/Los_Angeles",
    ]);
    await user.click(screen.getByRole("button", { name: "Save preferences" }));

    expect(onSave).toHaveBeenCalledWith({
      sports: ["nba"],
      oddsFormat: "decimal",
      timezone: "America/Los_Angeles",
      onboardingCompleted: true,
    });
  });
});
