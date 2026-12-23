/**
 * W2: the in-app notification real-time client (backend R2, `POST /notifications/realtime/ticket` +
 * `/notifications/realtime/stream`). One instance per signed-in tab, framework-free so it can be tested with a fake
 * WebSocket and fake timers; `useNotificationRealtime` wires it to React Query and the sign-in state.
 *
 * The socket is a "something changed, refetch" signal only. Every message is reduced to its event name: no title,
 * body, link or id from a message is ever read, stored or shown, so nothing on screen can come from the socket and
 * nothing can appear twice. REST stays the source of truth; the 30 s unread-count poll keeps running regardless.
 *
 * - Every connection uses a fresh single-use ticket from REST (authenticated with the usual Bearer header). The URL
 *   carries only that ticket, never the access or refresh token.
 * - `ready` (first connect and every reconnect) and each `notification.*` event ask for a refetch.
 * - Failures reconnect with exponential backoff and jitter; a 4408 (connection lifetime reached) reconnects at
 *   once. A 404 for the ticket, or a 4404 close, means real-time is off on the backend (or an older backend
 *   without it): the client stops and polling carries on.
 * - No message for two heartbeats (plus grace) means a dead socket: it is closed and replaced.
 * - Back online, or the tab visible again: a waiting reconnect happens at once. While offline or hidden, a
 *   reconnect waits for that instead of retrying in the background.
 * - `stop()` (sign-out, another user) closes the socket, cancels timers, ignores a ticket still on its way and
 *   removes every listener.
 */

import { ApiError } from "@/services/error";
import type { NotificationRealtimeTicket } from "@/types/notification";

export type RealtimeSignal = "resync" | "created" | "read" | "read_all";

export type RealtimeState =
  | "idle" // not started
  | "connecting" // fetching a ticket or opening the socket
  | "open" // `ready` received
  | "waiting" // a reconnect is scheduled
  | "paused" // offline or hidden: reconnects when that changes
  | "unavailable" // the backend has real-time off (or no such feature): polling only
  | "stopped";

/** The part of `WebSocket` the client uses (a test passes a fake). */
export interface WebSocketLike {
  readonly readyState: number;
  onopen: ((ev: Event) => void) | null;
  onmessage: ((ev: MessageEvent) => void) | null;
  onclose: ((ev: CloseEvent) => void) | null;
  onerror: ((ev: Event) => void) | null;
  close(code?: number, reason?: string): void;
}

export interface RealtimeClientOptions {
  fetchTicket: () => Promise<NotificationRealtimeTicket>;
  /** `ws(s)://…/notifications/realtime/stream`, without a query (`realtimeStreamUrl`). */
  streamUrl: string;
  onSignal: (signal: RealtimeSignal) => void;
  onStateChange?: (state: RealtimeState) => void;
  createSocket?: (url: string) => WebSocketLike;
  /** 0 ≤ x < 1; jitter source. */
  random?: () => number;
}

export const BACKOFF_BASE_MS = 1_000;
export const BACKOFF_MAX_MS = 60_000;
/** From asking for a ticket to receiving `ready`. */
export const CONNECT_TIMEOUT_MS = 15_000;
export const DEFAULT_HEARTBEAT_SECONDS = 25;
/** Extra time, past two heartbeats, before a silent socket counts as dead. */
export const HEARTBEAT_GRACE_MS = 5_000;
const MAX_TICKET_LENGTH = 512;

export const CLOSE_NORMAL = 1000;
export const CLOSE_DISABLED = 4404;
export const CLOSE_LIFETIME = 4408;
/** Sent by this client when it gives up on a silent socket (4000–4999 is the application range). */
export const CLOSE_HEARTBEAT_MISSED = 4000;

/**
 * Delay before reconnect attempt `attempt` (0-based): an exponential ceiling `min(max, base·2^attempt)`, of which a
 * random half is used ("equal jitter"), so tabs that dropped together do not reconnect together.
 */
export function backoffDelay(attempt: number, random: () => number = Math.random): number {
  const ceiling = Math.min(BACKOFF_MAX_MS, BACKOFF_BASE_MS * 2 ** Math.min(attempt, 30));
  return Math.round(ceiling / 2 + random() * (ceiling / 2));
}

/** The stream URL for an API base such as `https://api.sendlo.app/api/v1` (http → ws, https → wss). */
export function realtimeStreamUrl(apiBase: string, origin?: string): string {
  const url = new URL(apiBase, origin);
  url.pathname = `${url.pathname.replace(/\/+$/, "")}/notifications/realtime/stream`;
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.search = "";
  url.hash = "";
  url.username = "";
  url.password = "";
  return url.toString();
}

/**
 * A message reduced to what the client acts on: the event name, and for `ready` the heartbeat interval. Anything
 * else in the message (ids, counts, or a title a misbehaving server might add) is dropped here. `null` for
 * anything that is not a known event.
 */
export function parseRealtimeMessage(raw: unknown): { event: string; heartbeatSeconds?: number } | null {
  if (typeof raw !== "string" || raw.length > 64_000) return null;
  let message: unknown;
  try {
    message = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!message || typeof message !== "object") return null;
  const { event, data } = message as { event?: unknown; data?: unknown };
  switch (event) {
    case "ready": {
      const seconds = data && typeof data === "object" ? (data as { heartbeat_seconds?: unknown }).heartbeat_seconds : undefined;
      return typeof seconds === "number" && Number.isFinite(seconds)
        ? { event, heartbeatSeconds: Math.min(120, Math.max(5, seconds)) }
        : { event };
    }
    case "heartbeat":
    case "notification.created":
    case "notification.read":
    case "notification.read_all":
      return { event };
    default:
      return null;
  }
}

const SIGNALS: Record<string, RealtimeSignal> = {
  ready: "resync",
  "notification.created": "created",
  "notification.read": "read",
  "notification.read_all": "read_all",
};

export class NotificationRealtimeClient {
  private readonly options: RealtimeClientOptions;
  private readonly random: () => number;
  private state: RealtimeState = "idle";
  private socket: WebSocketLike | null = null;
  /** Bumped on every connection attempt and on stop; a late ticket or socket event from an older one is ignored. */
  private generation = 0;
  private attempt = 0;
  private heartbeatMs = DEFAULT_HEARTBEAT_SECONDS * 1000;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private watchdog: ReturnType<typeof setTimeout> | null = null;
  private listening = false;

  constructor(options: RealtimeClientOptions) {
    this.options = options;
    this.random = options.random ?? Math.random;
  }

  get currentState(): RealtimeState {
    return this.state;
  }

  start(): void {
    if (this.state !== "idle") return;
    this.listen(true);
    this.connectWhenPossible();
  }

  stop(): void {
    if (this.state === "stopped") return;
    this.generation += 1;
    this.clearTimers();
    this.listen(false);
    this.dropSocket(CLOSE_NORMAL, "client stopped");
    this.setState("stopped");
  }

  /* ------------------------------------------------------------------ connection */

  private connectWhenPossible(): void {
    if (!isOnline() || !isVisible()) {
      this.setState("paused");
      return;
    }
    void this.connect();
  }

  private async connect(): Promise<void> {
    this.clearTimers();
    const generation = ++this.generation;
    this.setState("connecting");
    // Covers a ticket request or a handshake that never finishes.
    this.armWatchdog(CONNECT_TIMEOUT_MS, generation);

    let ticket: string;
    try {
      const answer = await this.options.fetchTicket();
      ticket = typeof answer?.ticket === "string" ? answer.ticket : "";
      if (!ticket || ticket.length > MAX_TICKET_LENGTH) throw new Error("malformed ticket");
    } catch (error) {
      if (generation !== this.generation) return;
      if (error instanceof ApiError && error.status === 404) {
        this.becomeUnavailable();
        return;
      }
      this.fail(generation);
      return;
    }
    if (generation !== this.generation) return; // stopped, or replaced, while the ticket was on its way

    let socket: WebSocketLike;
    try {
      const create = this.options.createSocket ?? ((url: string) => new WebSocket(url));
      socket = create(`${this.options.streamUrl}?ticket=${encodeURIComponent(ticket)}`);
    } catch {
      this.fail(generation);
      return;
    }
    this.socket = socket;
    socket.onmessage = (ev) => {
      if (generation === this.generation) this.handleMessage(ev.data, generation);
    };
    socket.onclose = (ev) => {
      if (generation === this.generation) this.handleClose(ev.code, generation);
    };
    // An error is always followed by a close; that is where it is handled.
    socket.onerror = () => {};
  }

  private handleMessage(raw: unknown, generation: number): void {
    const message = parseRealtimeMessage(raw);
    if (!message) return;
    if (message.event === "ready") {
      if (message.heartbeatSeconds) this.heartbeatMs = message.heartbeatSeconds * 1000;
      this.attempt = 0;
      this.setState("open");
    }
    // Any known message proves the socket is alive.
    if (this.state === "open") this.armWatchdog(2 * this.heartbeatMs + HEARTBEAT_GRACE_MS, generation);
    const signal = SIGNALS[message.event];
    if (signal && this.state === "open") this.options.onSignal(signal);
  }

  private handleClose(code: number, generation: number): void {
    this.socket = null;
    if (code === CLOSE_DISABLED) {
      this.becomeUnavailable();
      return;
    }
    if (code === CLOSE_LIFETIME && this.state === "open") {
      // The server's planned end of a healthy connection: a new ticket and socket at once.
      this.attempt = 0;
      this.connectWhenPossible();
      return;
    }
    this.fail(generation);
  }

  /** A failed attempt or a lost connection: schedule the next one. */
  private fail(generation: number): void {
    if (generation !== this.generation) return;
    // Whatever is still on its way for this attempt (a slow ticket, a late socket event) is now ignored, so a
    // timed-out attempt can never open a second socket next to the retry.
    this.generation += 1;
    this.clearTimers();
    this.dropSocket(CLOSE_NORMAL, "reconnecting");
    if (!isOnline() || !isVisible()) {
      this.setState("paused");
      return;
    }
    const delay = backoffDelay(this.attempt, this.random);
    this.attempt += 1;
    this.setState("waiting");
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.connectWhenPossible();
    }, delay);
  }

  private becomeUnavailable(): void {
    this.generation += 1;
    this.clearTimers();
    this.listen(false);
    this.dropSocket(CLOSE_NORMAL, "real-time unavailable");
    this.setState("unavailable");
  }

  private armWatchdog(ms: number, generation: number): void {
    if (this.watchdog) clearTimeout(this.watchdog);
    this.watchdog = setTimeout(() => {
      this.watchdog = null;
      if (generation !== this.generation) return;
      this.dropSocket(CLOSE_HEARTBEAT_MISSED, "no heartbeat");
      this.fail(generation);
    }, ms);
  }

  /* ------------------------------------------------------------------ online / visibility */

  private readonly onOnline = () => this.wake();
  private readonly onVisibility = () => {
    if (isVisible()) this.wake();
  };
  private readonly onOffline = () => {
    // The socket would only notice later; close it now and wait for the network.
    if (this.state === "open" || this.state === "connecting" || this.state === "waiting") {
      this.generation += 1;
      this.clearTimers();
      this.dropSocket(CLOSE_NORMAL, "offline");
      this.setState("paused");
    }
  };

  /** Back online or visible: a waiting or paused reconnect happens now. */
  private wake(): void {
    if (this.state === "waiting" || this.state === "paused") this.connectWhenPossible();
  }

  private listen(on: boolean): void {
    if (on === this.listening || typeof window === "undefined") return;
    this.listening = on;
    const method = on ? "addEventListener" : "removeEventListener";
    window[method]("online", this.onOnline);
    window[method]("offline", this.onOffline);
    document[method]("visibilitychange", this.onVisibility);
  }

  /* ------------------------------------------------------------------ helpers */

  private dropSocket(code: number, reason: string): void {
    const socket = this.socket;
    this.socket = null;
    if (!socket) return;
    socket.onopen = socket.onmessage = socket.onclose = socket.onerror = null;
    try {
      socket.close(code, reason);
    } catch {
      // already closed
    }
  }

  private clearTimers(): void {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (this.watchdog) clearTimeout(this.watchdog);
    this.retryTimer = this.watchdog = null;
  }

  private setState(state: RealtimeState): void {
    if (this.state === state) return;
    this.state = state;
    this.options.onStateChange?.(state);
  }
}

function isOnline(): boolean {
  return typeof navigator === "undefined" || navigator.onLine !== false;
}

function isVisible(): boolean {
  return typeof document === "undefined" || document.visibilityState !== "hidden";
}
