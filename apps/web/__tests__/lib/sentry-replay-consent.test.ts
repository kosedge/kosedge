import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  init: vi.fn(),
  add: vi.fn(),
  send: vi.fn(),
  loaded: vi.fn(),
  stop: vi.fn(),
  start: vi.fn(),
  buffer: vi.fn(),
  create: vi.fn(),
  transport: {} as { send: (e: unknown) => Promise<unknown> },
  delay: null as Promise<void> | null,
}));

vi.mock("@sentry/nextjs", () => ({
  init: h.init,
  addIntegration: h.add,
  getClient: () => ({ getTransport: () => h.transport }),
}));

vi.mock("@/lib/sentry-replay", () => ({ replayIntegration: h.create }));

const KEY = "kosedge.analytics-consent";
const errorEnvelope = [{}, [[{ type: "event" }, {}]]];
const replayEnvelope = [
  {},
  [
    [{ type: "replay_event" }, {}],
    [{ type: "replay_recording" }, "recording"],
  ],
];

async function flush() {
  for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0));
}

async function load(dsn = "http://public@127.0.0.1:3112/1") {
  vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", dsn);
  await import("../../sentry.client.config");
  await flush();
  return import("@/lib/analytics/consent");
}

const listeners: Array<[string, EventListenerOrEventListenerObject]> = [];
const originalAdd = window.addEventListener.bind(window);

beforeEach(() => {
  vi.spyOn(window, "addEventListener").mockImplementation(
    (
      type: string,
      listener: EventListenerOrEventListenerObject,
      options?: boolean | AddEventListenerOptions,
    ) => {
      listeners.push([type, listener]);
      originalAdd(type, listener, options);
    },
  );
  vi.resetModules();
  vi.clearAllMocks();
  localStorage.clear();
  delete window.__keAnalyticsConsent;
  h.send.mockResolvedValue({});
  h.transport = { send: h.send };
  h.stop.mockResolvedValue(undefined);
  h.create.mockImplementation(() => ({
    name: "Replay",
    stop: h.stop,
    start: h.start,
    startBuffering: h.buffer,
  }));
});

afterEach(() => {
  for (const [type, listener] of listeners.splice(0))
    window.removeEventListener(type, listener);
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  localStorage.clear();
  delete window.__keAnalyticsConsent;
});

describe("Sentry replay consent", () => {
  it("starts error reporting without replay before any choice", async () => {
    await load();
    expect(h.init).toHaveBeenCalledTimes(1);
    expect(h.init.mock.calls[0][0].integrations ?? []).toEqual([]);
    expect(h.create).not.toHaveBeenCalled();
    expect(h.add).not.toHaveBeenCalled();
    await h.transport.send(errorEnvelope);
    await h.transport.send(replayEnvelope);
    expect(h.send).toHaveBeenCalledTimes(1);
    expect(h.send).toHaveBeenCalledWith(errorEnvelope);
  });

  it("does not load replay for the old cookie acknowledgement or after Decline", async () => {
    localStorage.setItem("kosedge.cookie-notice.acknowledged", "true");
    const consent = await load();
    consent.setAnalyticsConsent("denied");
    await flush();
    expect(h.create).not.toHaveBeenCalled();
    vi.resetModules();
    await load();
    expect(h.add).not.toHaveBeenCalled();
    localStorage.removeItem("kosedge.cookie-notice.acknowledged");
  });

  it("loads masked replay after Accept and stops it after Decline", async () => {
    const consent = await load();
    consent.setAnalyticsConsent("granted");
    consent.setAnalyticsConsent("granted");
    await flush();
    expect(h.create).toHaveBeenCalledTimes(1);
    expect(h.create).toHaveBeenCalledWith({
      maskAllText: true,
      blockAllMedia: true,
    });
    expect(h.add).toHaveBeenCalledTimes(1);
    expect(h.init).toHaveBeenCalledTimes(1);
    expect(h.init.mock.calls[0][0]).toMatchObject({
      replaysOnErrorSampleRate: 1,
      replaysSessionSampleRate: 0.1,
    });

    await h.transport.send(replayEnvelope);
    expect(h.send).toHaveBeenCalledWith(replayEnvelope);
    h.send.mockClear();

    consent.setAnalyticsConsent("denied");
    await flush();
    expect(h.stop).toHaveBeenCalledTimes(1);
    await h.transport.send(replayEnvelope);
    await h.transport.send(errorEnvelope);
    expect(h.send).toHaveBeenCalledTimes(1);
    expect(h.send).toHaveBeenCalledWith(errorEnvelope);

    consent.setAnalyticsConsent("granted");
    await flush();
    expect(h.create).toHaveBeenCalledTimes(1);
    expect(h.start.mock.calls.length + h.buffer.mock.calls.length).toBe(1);
  });

  it("loads replay on a later visit with stored Accept and follows other tabs", async () => {
    localStorage.setItem(KEY, "granted");
    await load();
    expect(h.add).toHaveBeenCalledTimes(1);
    localStorage.setItem(KEY, "denied");
    window.dispatchEvent(new StorageEvent("storage", { key: KEY }));
    await flush();
    expect(h.stop).toHaveBeenCalledTimes(1);
  });

  it("does nothing when no DSN is configured", async () => {
    localStorage.setItem(KEY, "granted");
    await load("");
    expect(h.init).not.toHaveBeenCalled();
    expect(h.add).not.toHaveBeenCalled();
  });
});
