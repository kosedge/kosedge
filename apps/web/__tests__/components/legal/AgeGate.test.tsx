import { describe, expect, it, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AgeGate from "@/components/legal/AgeGate";
import {
  AGE_GATE_STORAGE_KEY,
  HELP_PHONE_LABEL,
  HELP_PHONE_TEL,
} from "@/lib/legal/trust-ui";

describe("AgeGate", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("asks for 21+ confirmation on product routes", async () => {
    render(<AgeGate pathname="/" />);
    expect(await screen.findByTestId("age-gate")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /i am 21 or older/i }),
    ).toBeInTheDocument();
  });

  it("does not block legal pages", async () => {
    const { container } = render(<AgeGate pathname="/terms" />);
    await waitFor(() => {
      expect(container.querySelector("[data-testid=age-gate]")).toBeNull();
    });
  });

  it("stores confirmation and dismisses", async () => {
    const user = userEvent.setup();
    render(<AgeGate pathname="/pricing" />);
    await screen.findByTestId("age-gate");
    await user.click(screen.getByRole("button", { name: /i am 21 or older/i }));
    await waitFor(() => {
      expect(screen.queryByTestId("age-gate")).not.toBeInTheDocument();
    });
    expect(window.localStorage.getItem(AGE_GATE_STORAGE_KEY)).toBe("yes");
  });

  it("shows 1-800-GAMBLER after an under-21 decline", async () => {
    const user = userEvent.setup();
    render(<AgeGate pathname="/" />);
    await screen.findByTestId("age-gate");
    await user.click(screen.getByRole("button", { name: /i am under 21/i }));
    const help = await screen.findByRole("link", { name: HELP_PHONE_LABEL });
    expect(help).toHaveAttribute("href", HELP_PHONE_TEL);
    expect(
      screen.getByRole("link", { name: "Responsible Gaming" }),
    ).toHaveAttribute("href", "/responsible-gaming");
  });
});
