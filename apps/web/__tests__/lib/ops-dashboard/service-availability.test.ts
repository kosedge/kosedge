import { describe, expect, it } from "vitest";
import {
  classifyRailwayService,
  classifyAllRailwayServices,
  classifyWebPing,
  resolveWebPingUrl,
} from "@/lib/ops-dashboard/service-availability";

describe("classifyWebPing", () => {
  it("is ok on HTTP 200 with body.ok", () => {
    expect(
      classifyWebPing({ reached: true, httpStatus: 200, bodyOk: true }).state,
    ).toBe("ok");
  });

  it("is degraded when the ping is reached but not ok", () => {
    expect(
      classifyWebPing({ reached: true, httpStatus: 500, bodyOk: false }).state,
    ).toBe("degraded");
  });

  it("is unknown when the ping does not complete", () => {
    expect(classifyWebPing(null).state).toBe("unknown");
    expect(
      classifyWebPing({ reached: false, httpStatus: null, bodyOk: false })
        .state,
    ).toBe("unknown");
  });
});

describe("classifyRailwayService — C10 never a pass", () => {
  it("is offline-expected while C10 holds, even if /health returned 200", () => {
    const item = classifyRailwayService({
      id: "model-service",
      c10Holds: true,
      probe: { reached: true, httpStatus: 200, bodyOk: true },
    });
    expect(item.state).toBe("offline-expected");
    expect(item.state).not.toBe("ok");
    expect(item.detail).toMatch(/not a pass/i);
  });

  it("marks worker, beat, postgres, and redis offline-expected while C10 holds", () => {
    const items = classifyAllRailwayServices({
      c10Holds: true,
      modelServiceProbe: { reached: true, httpStatus: 200, bodyOk: true },
    });
    expect(items.every((i) => i.state === "offline-expected")).toBe(true);
    expect(items.some((i) => i.state === "ok")).toBe(false);
  });

  it("allows model-service ok only after C10 is cleared and /health is 200", () => {
    const item = classifyRailwayService({
      id: "model-service",
      c10Holds: false,
      probe: { reached: true, httpStatus: 200, bodyOk: true },
    });
    expect(item.state).toBe("ok");
  });

  it("is degraded after C10 clear when /health is not ok", () => {
    const item = classifyRailwayService({
      id: "model-service",
      c10Holds: false,
      probe: { reached: true, httpStatus: 503, bodyOk: false },
    });
    expect(item.state).toBe("degraded");
  });

  it("does not invent a pass for worker/beat/postgres/redis after C10 clear", () => {
    for (const id of ["worker", "beat", "postgres", "redis"] as const) {
      const item = classifyRailwayService({
        id,
        c10Holds: false,
        probe: { reached: true, httpStatus: 200, bodyOk: true },
      });
      expect(item.state).toBe("unknown");
      expect(item.state).not.toBe("ok");
    }
  });
});

describe("resolveWebPingUrl", () => {
  it("uses SITE_URL when set", () => {
    expect(resolveWebPingUrl({ SITE_URL: "https://preview.example" })).toBe(
      "https://preview.example/api/ping",
    );
  });

  it("defaults to www.kosedge.com", () => {
    expect(resolveWebPingUrl({})).toBe("https://www.kosedge.com/api/ping");
  });
});
