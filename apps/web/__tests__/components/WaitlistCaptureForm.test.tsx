import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import WaitlistCaptureForm from "@/components/WaitlistCaptureForm";
import {
  WAITLIST_CLOSED_MESSAGE,
  WAITLIST_PRIVACY_NOTICE_HEADING,
} from "@/lib/waitlist/privacy";

describe("WaitlistCaptureForm", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it("defaults closed and does not fetch", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    render(<WaitlistCaptureForm />);
    expect(screen.getByText(WAITLIST_CLOSED_MESSAGE)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /join waitlist/i })).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("shows privacy copy for counsel review when enabled", () => {
    render(<WaitlistCaptureForm enabled />);
    expect(
      screen.getByText(WAITLIST_PRIVACY_NOTICE_HEADING),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(/founding-member access/i),
    ).toBeInTheDocument();
  });

  it("posts join payload when enabled and consented", async () => {
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true, message: "queued" }),
    });
    vi.stubGlobal("fetch", fetchSpy);
    const user = userEvent.setup();
    render(<WaitlistCaptureForm enabled source="test" />);

    await user.type(screen.getByLabelText(/^Email$/i), "join@example.com");
    await user.click(screen.getByLabelText(/I agree to be contacted/i));
    await user.click(screen.getByRole("button", { name: /join waitlist/i }));

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/waitlist");
    expect(init.method).toBe("POST");
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body.email).toBe("join@example.com");
    expect(body.consent).toBe(true);
    expect(body.source).toBe("test");
  });
});
