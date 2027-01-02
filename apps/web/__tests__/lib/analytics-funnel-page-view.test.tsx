import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FunnelPageView } from "@/lib/analytics/FunnelPageView";

describe("FunnelPageView", () => {
  afterEach(() => {
    cleanup();
    delete window.gtag;
    delete window.dataLayer;
    delete window.__keAnalyticsConsent;
  });

  it("fires the catalog event once on mount", () => {
    const gtag = vi.fn();
    window.gtag = gtag;
    window.__keAnalyticsConsent = "granted";

    render(<FunnelPageView event="discovery" surface="home" />);

    expect(gtag).toHaveBeenCalledTimes(1);
    expect(gtag.mock.calls[0]?.[0]).toBe("event");
    expect(gtag.mock.calls[0]?.[1]).toBe("ke_discovery");
    expect(gtag.mock.calls[0]?.[2]).toMatchObject({ surface: "home" });
  });
});
