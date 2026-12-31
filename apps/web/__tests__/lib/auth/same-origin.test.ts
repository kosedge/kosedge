import { describe, expect, it } from "vitest";
import { isSameOriginBrowserRequest } from "@/lib/auth/same-origin";

function req(headers: Record<string, string>, url = "http://localhost/api/account/data-request") {
  return new Request(url, { method: "POST", headers });
}

describe("isSameOriginBrowserRequest", () => {
  it("accepts matching Origin", () => {
    expect(
      isSameOriginBrowserRequest(
        req({ Origin: "http://localhost", "Content-Type": "application/json" }),
      ),
    ).toBe(true);
  });

  it("accepts matching Referer when Origin is omitted", () => {
    expect(
      isSameOriginBrowserRequest(
        req({ Referer: "http://localhost/account" }),
      ),
    ).toBe(true);
  });

  it("rejects missing Origin and Referer", () => {
    expect(isSameOriginBrowserRequest(req({}))).toBe(false);
  });

  it("rejects Origin null", () => {
    expect(isSameOriginBrowserRequest(req({ Origin: "null" }))).toBe(false);
  });

  it("rejects a different Origin", () => {
    expect(
      isSameOriginBrowserRequest(req({ Origin: "https://evil.example" })),
    ).toBe(false);
  });

  it("rejects Sec-Fetch-Site cross-site even with a matching Origin", () => {
    expect(
      isSameOriginBrowserRequest(
        req({
          Origin: "http://localhost",
          "Sec-Fetch-Site": "cross-site",
        }),
      ),
    ).toBe(false);
  });

  it("rejects Sec-Fetch-Site same-site (sibling host)", () => {
    expect(
      isSameOriginBrowserRequest(
        req({
          Origin: "http://localhost",
          "Sec-Fetch-Site": "same-site",
        }),
      ),
    ).toBe(false);
  });

  it("accepts forwarded host that matches Origin", () => {
    expect(
      isSameOriginBrowserRequest(
        new Request("http://127.0.0.1/api/account/data-request", {
          method: "POST",
          headers: {
            Origin: "https://www.kosedge.com",
            Host: "127.0.0.1",
            "X-Forwarded-Host": "www.kosedge.com",
            "X-Forwarded-Proto": "https",
          },
        }),
      ),
    ).toBe(true);
  });
});
