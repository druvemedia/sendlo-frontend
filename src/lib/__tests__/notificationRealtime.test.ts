import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/services/error";
import { FakeWebSocket } from "@/test/fake-websocket";
import {
  BACKOFF_MAX_MS,
  CLOSE_HEARTBEAT_MISSED,
  CONNECT_TIMEOUT_MS,
  HEARTBEAT_GRACE_MS,
  NotificationRealtimeClient,
  backoffDelay,
  parseRealtimeMessage,
  realtimeStreamUrl,
  type RealtimeSignal,
} from "@/lib/notificationRealtime";
import type { NotificationRealtimeTicket } from "@/types/notification";

const STREAM = "wss://api.example/api/v1/notifications/realtime/stream";

describe("realtimeStreamUrl", () => {
  it.each([
    ["https://api.sendlo.app/api/v1", "wss://api.sendlo.app/api/v1/notifications/realtime/stream"],
    ["https://api.sendlo.app/api/v1/", "wss://api.sendlo.app/api/v1/notifications/realtime/stream"],
    ["http://localhost/api/v1", "ws://localhost/api/v1/notifications/realtime/stream"],
    ["https://gw.example/prefix/api/v1", "wss://gw.example/prefix/api/v1/notifications/realtime/stream"],
    ["https://user:secret@api.example/api/v1?x=1#y", "wss://api.example/api/v1/notifications/realtime/stream"],
  ])("%s → %s", (base, expected) => {
    expect(realtimeStreamUrl(base)).toBe(expected);
  });

  it("resolves a relative base against the page's origin", () => {
    expect(realtimeStreamUrl("/api/v1", "https://app.example")).toBe(
      "wss://app.example/api/v1/notifications/realtime/stream",
    );
  });
});

describe("backoffDelay", () => {
  it("doubles its ceiling per attempt, uses a random half of it, and stops at the maximum", () => {
    expect([0, 1, 2, 3].map((n) => backoffDelay(n, () => 0))).toEqual([500, 1000, 2000, 4000]);
    expect([0, 1, 2, 3].map((n) => backoffDelay(n, () => 0.999999))).toEqual([1000, 2000, 4000, 8000]);
    expect(backoffDelay(10, () => 0)).toBe(BACKOFF_MAX_MS / 2);
    expect(backoffDelay(500, () => 0.999999)).toBe(BACKOFF_MAX_MS);
  });
});

describe("parseRealtimeMessage", () => {
  it("keeps only the event name, whatever else a message carries", () => {
    const message = { event: "notification.created", data: { id: "n-1", title: "Secret title", body: "Secret body" } };
    expect(parseRealtimeMessage(JSON.stringify(message))).toEqual({ event: "notification.created" });
    expect(parseRealtimeMessage(JSON.stringify({ event: "notification.read", data: { ids: ["a"] } }))).toEqual({
      event: "notification.read",
    });
  });

  it("reads the heartbeat from ready, kept within 5–120 s", () => {
    const ready = (s: unknown) => JSON.stringify({ event: "ready", data: { heartbeat_seconds: s } });
    expect(parseRealtimeMessage(ready(25))).toEqual({ event: "ready", heartbeatSeconds: 25 });
    expect(parseRealtimeMessage(ready(1))).toEqual({ event: "ready", heartbeatSeconds: 5 });
    expect(parseRealtimeMessage(ready(9999))).toEqual({ event: "ready", heartbeatSeconds: 120 });
    expect(parseRealtimeMessage(ready("25"))).toEqual({ event: "ready" });
  });

  it.each([
    ["not json", "{"],
    ["an unknown event", JSON.stringify({ event: "notification.deleted", data: {} })],
    ["no event", JSON.stringify({ data: {} })],
    ["a non-string frame", new ArrayBuffer(4)],
    ["null", "null"],
  ])("ignores %s", (_label, raw) => {
    expect(parseRealtimeMessage(raw)).toBeNull();
  });
});

describe("NotificationRealtimeClient", () => {
  let tickets: number;
  let fetchTicket: ReturnType<typeof vi.fn<() => Promise<NotificationRealtimeTicket>>>;
  let signals: RealtimeSignal[];
  let client: NotificationRealtimeClient;

  const issue = () => {
    tickets += 1;
    return Promise.resolve({ ticket: `ticket-${tickets}`, expires_in: 30 });
  };
  const flush = () => vi.advanceTimersByTimeAsync(0);

  function makeClient() {
    client = new NotificationRealtimeClient({
      fetchTicket,
      streamUrl: STREAM,
      onSignal: (s) => signals.push(s),
      random: () => 0, // the shortest delay of each backoff step: 500, 1000, 2000 … ms
    });
    return client;
  }

  async function connected() {
    makeClient().start();
    await flush();
    FakeWebSocket.last.accept();
    return FakeWebSocket.last;
  }

  function setVisibility(state: "visible" | "hidden") {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
    document.dispatchEvent(new Event("visibilitychange"));
  }

  function setOnline(online: boolean) {
    Object.defineProperty(navigator, "onLine", { configurable: true, get: () => online });
    window.dispatchEvent(new Event(online ? "online" : "offline"));
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("WebSocket", FakeWebSocket);
    FakeWebSocket.reset();
    tickets = 0;
    fetchTicket = vi.fn(issue);
    signals = [];
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
    Object.defineProperty(navigator, "onLine", { configurable: true, get: () => true });
  });

  afterEach(() => {
    client?.stop();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("opens the stream with a fresh ticket in the URL and nothing else", async () => {
    makeClient().start();
    expect(client.currentState).toBe("connecting");
    await flush();
    expect(fetchTicket).toHaveBeenCalledTimes(1);
    expect(FakeWebSocket.instances).toHaveLength(1);
    expect(FakeWebSocket.last.url).toBe(`${STREAM}?ticket=ticket-1`);
    expect(FakeWebSocket.last.url).not.toMatch(/bearer|token=|access|refresh|eyJ/i);
  });

  it("encodes the ticket", async () => {
    fetchTicket.mockResolvedValueOnce({ ticket: "a b&c=d/+", expires_in: 30 });
    makeClient().start();
    await flush();
    expect(FakeWebSocket.last.url).toBe(`${STREAM}?ticket=a%20b%26c%3Dd%2F%2B`);
  });

  it("asks for a refetch on ready and on each notification event, and sends nothing", async () => {
    const socket = await connected();
    expect(client.currentState).toBe("open");
    expect(signals).toEqual(["resync"]);

    socket.emit({ event: "notification.created", data: { id: "n-9", title: "Never shown" } });
    socket.emit({ event: "notification.read", data: { ids: ["n-1", "n-2"] } });
    socket.emit({ event: "notification.read_all", data: { marked_read: 3 } });
    socket.emit({ event: "heartbeat", data: {} });
    socket.emit({ event: "something.else", data: {} });
    socket.emit("garbage");
    expect(signals).toEqual(["resync", "created", "read", "read_all"]);
    expect(socket.sent).toEqual([]);
  });

  it("ignores notification events that arrive before ready", async () => {
    makeClient().start();
    await flush();
    FakeWebSocket.last.emit({ event: "notification.created", data: { id: "n-1" } });
    expect(signals).toEqual([]);
  });

  it("reconnects at once, with a new ticket, when the server ends a healthy connection (4408)", async () => {
    const first = await connected();
    first.serverClose(4408);
    await flush();
    expect(fetchTicket).toHaveBeenCalledTimes(2);
    expect(FakeWebSocket.instances).toHaveLength(2);
    expect(FakeWebSocket.last.url).toBe(`${STREAM}?ticket=ticket-2`);
    FakeWebSocket.last.accept();
    expect(signals).toEqual(["resync", "resync"]); // every reconnection refetches
  });

  it("backs off exponentially after failures and starts over after a good connection", async () => {
    fetchTicket.mockRejectedValue(new ApiError(503, "unavailable", [], null));
    makeClient().start();
    await flush();
    expect(fetchTicket).toHaveBeenCalledTimes(1);
    expect(client.currentState).toBe("waiting");

    for (const [delay, calls] of [[500, 2], [1000, 3], [2000, 4], [4000, 5]] as const) {
      await vi.advanceTimersByTimeAsync(delay - 1);
      expect(fetchTicket).toHaveBeenCalledTimes(calls - 1);
      await vi.advanceTimersByTimeAsync(1);
      expect(fetchTicket).toHaveBeenCalledTimes(calls);
    }

    fetchTicket.mockImplementation(issue);
    await vi.advanceTimersByTimeAsync(8000);
    FakeWebSocket.last.accept();
    FakeWebSocket.last.serverClose(1011); // the server lost Redis
    await vi.advanceTimersByTimeAsync(499);
    expect(FakeWebSocket.instances).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(FakeWebSocket.instances).toHaveLength(2); // back to the first step
  });

  it("never waits longer than the maximum", async () => {
    fetchTicket.mockRejectedValue(new ApiError(0, "Network request failed", [], null));
    makeClient().start();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    const before = fetchTicket.mock.calls.length;
    await vi.advanceTimersByTimeAsync(BACKOFF_MAX_MS);
    expect(fetchTicket.mock.calls.length).toBeGreaterThan(before);
  });

  it("treats a refused handshake like any failure: backoff, then a new ticket", async () => {
    makeClient().start();
    await flush();
    FakeWebSocket.last.serverClose(1006);
    expect(client.currentState).toBe("waiting");
    await vi.advanceTimersByTimeAsync(500);
    expect(FakeWebSocket.instances).toHaveLength(2);
    expect(FakeWebSocket.last.url).toBe(`${STREAM}?ticket=ticket-2`); // a ticket is never reused
  });

  it.each([
    ["the ticket route answers 404 (switched off, or a backend without real-time)", "ticket"],
    ["the stream closes with 4404", "close"],
  ])("stops for good when %s; polling carries on", async (_label, how) => {
    if (how === "ticket") {
      fetchTicket.mockRejectedValue(new ApiError(404, "Not found", [], null));
      makeClient().start();
      await flush();
    } else {
      const socket = await connected();
      socket.serverClose(4404);
    }
    expect(client.currentState).toBe("unavailable");
    const calls = fetchTicket.mock.calls.length;
    setOnline(true);
    setVisibility("visible");
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(fetchTicket).toHaveBeenCalledTimes(calls);
  });

  it("replaces a socket that goes silent for two heartbeats", async () => {
    const socket = await connected(); // heartbeat 25 s
    const deadline = 2 * 25_000 + HEARTBEAT_GRACE_MS;
    await vi.advanceTimersByTimeAsync(deadline - 1000);
    socket.emit({ event: "heartbeat", data: {} }); // alive: the deadline starts again
    await vi.advanceTimersByTimeAsync(deadline - 1000);
    expect(socket.closedWith).toBeNull();

    await vi.advanceTimersByTimeAsync(1000);
    expect(socket.closedWith?.code).toBe(CLOSE_HEARTBEAT_MISSED);
    expect(client.currentState).toBe("waiting");
    await vi.advanceTimersByTimeAsync(500);
    expect(FakeWebSocket.instances).toHaveLength(2);
  });

  it("uses the heartbeat the server announces", async () => {
    makeClient().start();
    await flush();
    const socket = FakeWebSocket.last;
    socket.accept(10);
    await vi.advanceTimersByTimeAsync(2 * 10_000 + HEARTBEAT_GRACE_MS);
    expect(socket.closedWith?.code).toBe(CLOSE_HEARTBEAT_MISSED);
  });

  it("gives up on an attempt that never gets ready, and ignores a ticket that arrives late", async () => {
    let release!: (t: NotificationRealtimeTicket) => void;
    fetchTicket.mockImplementationOnce(() => new Promise((resolve) => (release = resolve)));
    makeClient().start();
    await vi.advanceTimersByTimeAsync(CONNECT_TIMEOUT_MS);
    expect(client.currentState).toBe("waiting");
    release({ ticket: "late", expires_in: 30 });
    await flush();
    expect(FakeWebSocket.instances).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(500);
    expect(FakeWebSocket.last.url).toBe(`${STREAM}?ticket=ticket-1`);
  });

  it("closes the socket when the network goes, and reconnects as soon as it is back", async () => {
    const socket = await connected();
    setOnline(false);
    expect(socket.closedWith?.code).toBe(1000);
    expect(client.currentState).toBe("paused");
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(fetchTicket).toHaveBeenCalledTimes(1);

    setOnline(true);
    await flush();
    expect(fetchTicket).toHaveBeenCalledTimes(2);
    FakeWebSocket.last.accept();
    expect(signals).toEqual(["resync", "resync"]);
  });

  it("waits for the tab to be visible before reconnecting, then does so at once", async () => {
    const socket = await connected();
    setVisibility("hidden");
    expect(socket.closedWith).toBeNull(); // an open socket stays open in the background
    socket.serverClose(1011);
    expect(client.currentState).toBe("paused");
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(fetchTicket).toHaveBeenCalledTimes(1);

    setVisibility("visible");
    await flush();
    expect(fetchTicket).toHaveBeenCalledTimes(2);
  });

  it("skips the rest of a backoff when the network returns or the tab is shown", async () => {
    fetchTicket.mockRejectedValueOnce(new ApiError(503, "", [], null)).mockRejectedValueOnce(new ApiError(503, "", [], null));
    makeClient().start();
    await flush();
    expect(client.currentState).toBe("waiting");
    setOnline(true);
    await flush();
    expect(fetchTicket).toHaveBeenCalledTimes(2);
    setVisibility("visible");
    await flush();
    expect(fetchTicket).toHaveBeenCalledTimes(3);
  });

  it("does not start while offline", async () => {
    Object.defineProperty(navigator, "onLine", { configurable: true, get: () => false });
    makeClient().start();
    await flush();
    expect(client.currentState).toBe("paused");
    expect(fetchTicket).not.toHaveBeenCalled();
  });

  describe("stop (sign-out)", () => {
    it("closes the socket and leaves nothing running", async () => {
      const socket = await connected();
      client.stop();
      expect(socket.closedWith?.code).toBe(1000);
      expect(client.currentState).toBe("stopped");
      setOnline(true);
      setVisibility("visible");
      await vi.advanceTimersByTimeAsync(60 * 60_000);
      expect(fetchTicket).toHaveBeenCalledTimes(1);
      expect(FakeWebSocket.instances).toHaveLength(1);
      socket.emit({ event: "notification.created", data: { id: "n-1" } });
      expect(signals).toEqual(["resync"]);
    });

    it("cancels a scheduled reconnect", async () => {
      fetchTicket.mockRejectedValue(new ApiError(503, "", [], null));
      makeClient().start();
      await flush();
      client.stop();
      await vi.advanceTimersByTimeAsync(60 * 60_000);
      expect(fetchTicket).toHaveBeenCalledTimes(1);
    });

    it("never opens a socket with a ticket that arrives after it", async () => {
      let release!: (t: NotificationRealtimeTicket) => void;
      fetchTicket.mockImplementationOnce(() => new Promise((resolve) => (release = resolve)));
      makeClient().start();
      await flush();
      client.stop();
      release({ ticket: "late", expires_in: 30 });
      await flush();
      expect(FakeWebSocket.instances).toHaveLength(0);
    });
  });
});
