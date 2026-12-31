import { afterEach, describe, expect, it } from "vitest";
import { isSameOriginBrowserRequest } from "@/lib/auth/same-origin";
import { SITE_ORIGIN } from "@/lib/seo";

function req(
  headers: Record<string, string>,
  url = "http://localhost/api/account/data-request",
) {
  return new Request(url, { method: "POST", headers });
}

const previous = {
  nodeEnv: process.env.NODE_ENV,
  vercelEnv: process.env.VERCEL_ENV,
  vercelUrl: process.env.VERCEL_URL,
  vercelBranch: process.env.VERCEL_BRANCH_URL,
};

afterEach(() => {
  process.env.NODE_ENV = previous.nodeEnv;
  if (previous.vercelEnv === undefined) delete process.env.VERCEL_ENV;
  else process.env.VERCEL_ENV = previous.vercelEnv;
  if (previous.vercelUrl === undefined) delete process.env.VERCEL_URL;
  else process.env.VERCEL_URL = previous.vercelUrl;
  if (previous.vercelBranch === undefined) delete process.env.VERCEL_BRANCH_URL;
  else process.env.VERCEL_BRANCH_URL = previous.vercelBranch;
});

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
      isSameOriginBrowserRequest(req({ Referer: "http://localhost/account" })),
    ).toBe(true);
  });

  it("rejects missing Origin and Referer", () => {
    expect(isSameOriginBrowserRequest(req({}))).toBe(false);
  });

  it("rejects Origin null even when Referer matches", () => {
    expect(
      isSameOriginBrowserRequest(
        req({
          Origin: "null",
          Referer: "http://localhost/account",
        }),
      ),
    ).toBe(false);
  });

  it("rejects an unparsable Origin even when Referer matches", () => {
    expect(
      isSameOriginBrowserRequest(
        req({
          Origin: "not a url",
          Referer: "http://localhost/account",
        }),
      ),
    ).toBe(false);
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

  it("rejects Origin https://evil.example even when Host says evil.example", () => {
    process.env.NODE_ENV = "production";
    process.env.VERCEL_ENV = "production";
    delete process.env.VERCEL_URL;
    delete process.env.VERCEL_BRANCH_URL;
    expect(
      isSameOriginBrowserRequest(
        new Request("https://www.kosedge.com/api/account/data-request", {
          method: "POST",
          headers: {
            Origin: "https://evil.example",
            Host: "evil.example",
          },
        }),
      ),
    ).toBe(false);
  });

  it("rejects Origin https://evil.example even when X-Forwarded-Host says evil.example", () => {
    process.env.NODE_ENV = "production";
    process.env.VERCEL_ENV = "production";
    delete process.env.VERCEL_URL;
    delete process.env.VERCEL_BRANCH_URL;
    expect(
      isSameOriginBrowserRequest(
        new Request("https://www.kosedge.com/api/account/data-request", {
          method: "POST",
          headers: {
            Origin: "https://evil.example",
            Host: "www.kosedge.com",
            "X-Forwarded-Host": "evil.example",
            "X-Forwarded-Proto": "https",
          },
        }),
      ),
    ).toBe(false);
  });

  it("accepts the configured canonical site origin", () => {
    process.env.NODE_ENV = "production";
    process.env.VERCEL_ENV = "production";
    delete process.env.VERCEL_URL;
    expect(
      isSameOriginBrowserRequest(
        req({ Origin: SITE_ORIGIN }, `${SITE_ORIGIN}/api/account/data-request`),
      ),
    ).toBe(true);
  });

  it("rejects a Vercel preview host when VERCEL_ENV is unset", () => {
    process.env.NODE_ENV = "production";
    delete process.env.VERCEL_ENV;
    process.env.VERCEL_URL = "kosedge-git-preview.vercel.app";
    process.env.VERCEL_BRANCH_URL = "kosedge-git-preview.vercel.app";
    expect(
      isSameOriginBrowserRequest(
        req(
          { Origin: "https://kosedge-git-preview.vercel.app" },
          "https://kosedge-git-preview.vercel.app/api/account/data-request",
        ),
      ),
    ).toBe(false);
  });

  it("rejects a Vercel preview host when VERCEL_ENV is production", () => {
    process.env.NODE_ENV = "production";
    process.env.VERCEL_ENV = "production";
    process.env.VERCEL_URL = "kosedge-git-preview.vercel.app";
    process.env.VERCEL_BRANCH_URL = "kosedge-git-preview.vercel.app";
    expect(
      isSameOriginBrowserRequest(
        req(
          { Origin: "https://kosedge-git-preview.vercel.app" },
          "https://kosedge-git-preview.vercel.app/api/account/data-request",
        ),
      ),
    ).toBe(false);
  });

  it("accepts a Vercel preview host when VERCEL_ENV is preview", () => {
    process.env.NODE_ENV = "production";
    process.env.VERCEL_ENV = "preview";
    process.env.VERCEL_URL = "kosedge-git-preview.vercel.app";
    process.env.VERCEL_BRANCH_URL = "kosedge-git-branch.vercel.app";
    expect(
      isSameOriginBrowserRequest(
        req(
          { Origin: "https://kosedge-git-preview.vercel.app" },
          "https://kosedge-git-preview.vercel.app/api/account/data-request",
        ),
      ),
    ).toBe(true);
    expect(
      isSameOriginBrowserRequest(
        req(
          { Origin: "https://kosedge-git-branch.vercel.app" },
          "https://kosedge-git-branch.vercel.app/api/account/data-request",
        ),
      ),
    ).toBe(true);
  });

  it("rejects a Vercel preview host when VERCEL_ENV is development", () => {
    process.env.NODE_ENV = "production";
    process.env.VERCEL_ENV = "development";
    process.env.VERCEL_URL = "kosedge-git-preview.vercel.app";
    process.env.VERCEL_BRANCH_URL = "kosedge-git-preview.vercel.app";
    expect(
      isSameOriginBrowserRequest(
        req(
          { Origin: "https://kosedge-git-preview.vercel.app" },
          "https://kosedge-git-preview.vercel.app/api/account/data-request",
        ),
      ),
    ).toBe(false);
  });
});
