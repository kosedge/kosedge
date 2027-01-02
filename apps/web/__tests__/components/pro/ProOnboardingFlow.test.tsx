import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ProOnboardingFlow from "@/components/pro/dashboard/ProOnboardingFlow";
import { FOOTBALL_PUBLIC_NUMBERS_HEADING } from "@/lib/cfb-edge-board-public";

const publicFlags = vi.hoisted(() => ({ nfl: false, cfb: false }));

vi.mock("@/lib/cfb-edge-board-public", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/cfb-edge-board-public")>();
  return {
    ...actual,
    isFootballPublicFlagOff(sport: string) {
      const key = String(sport).toLowerCase();
      if (key === "nfl") return publicFlags.nfl !== true;
      if (key === "cfb") return publicFlags.cfb !== true;
      return false;
    },
  };
});

describe("ProOnboardingFlow", () => {
  beforeEach(() => {
    publicFlags.nfl = false;
    publicFlags.cfb = false;
  });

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

  it("appends Coming soon on NFL and CFB chips while flags are false and still allows select", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(<ProOnboardingFlow onSave={onSave} />);
    const nfl = screen.getByRole("checkbox", {
      name: `NFL ${FOOTBALL_PUBLIC_NUMBERS_HEADING}`,
    });
    expect(
      screen.getByRole("checkbox", {
        name: `College Football ${FOOTBALL_PUBLIC_NUMBERS_HEADING}`,
      }),
    ).toBeInTheDocument();
    await user.click(nfl);
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await user.click(screen.getByRole("button", { name: "Save preferences" }));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ sports: ["nfl"] }),
    );
  });

  it("does not append Coming soon on NFL when the public flag is true", () => {
    publicFlags.nfl = true;
    render(<ProOnboardingFlow />);
    expect(screen.getByRole("checkbox", { name: "NFL" })).toBeInTheDocument();
    expect(
      screen.queryByRole("checkbox", {
        name: `NFL ${FOOTBALL_PUBLIC_NUMBERS_HEADING}`,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", {
        name: `College Football ${FOOTBALL_PUBLIC_NUMBERS_HEADING}`,
      }),
    ).toBeInTheDocument();
  });
});
