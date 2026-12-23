import type { WebSocketLike } from "@/lib/notificationRealtime";

/**
 * A WebSocket stand-in for unit tests: records every instance and what closed it, and lets a test play the server
 * (`accept`, `send`, `serverClose`). Install with `vi.stubGlobal("WebSocket", FakeWebSocket)`.
 */
export class FakeWebSocket implements WebSocketLike {
  static instances: FakeWebSocket[] = [];

  static reset() {
    FakeWebSocket.instances = [];
  }

  static get last(): FakeWebSocket {
    const socket = FakeWebSocket.instances.at(-1);
    if (!socket) throw new Error("no WebSocket was opened");
    return socket;
  }

  readonly url: string;
  readyState = 0;
  onopen: ((ev: Event) => void) | null = null;
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onclose: ((ev: CloseEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  /** Set when the client closes it. */
  closedWith: { code?: number; reason?: string } | null = null;
  /** Frames the client sent (it should send none). */
  sent: unknown[] = [];

  constructor(url: string) {
    this.url = url;
    FakeWebSocket.instances.push(this);
  }

  send(data: unknown) {
    this.sent.push(data);
  }

  close(code?: number, reason?: string) {
    this.closedWith = { code, reason };
    this.readyState = 3;
  }

  /** The server accepts and sends `ready`. */
  accept(heartbeatSeconds = 25) {
    this.readyState = 1;
    this.onopen?.(new Event("open"));
    this.emit({ event: "ready", data: { heartbeat_seconds: heartbeatSeconds, max_connection_seconds: 3300 } });
  }

  /** A frame from the server: an object is sent as JSON, a string as is. */
  emit(message: unknown) {
    const data = typeof message === "string" ? message : JSON.stringify(message);
    this.onmessage?.({ data } as MessageEvent);
  }

  /** The server (or the network) closes it. 1006 is what a browser reports for a refused handshake. */
  serverClose(code = 1006) {
    this.readyState = 3;
    this.onerror?.(new Event("error"));
    this.onclose?.({ code, reason: "", wasClean: code !== 1006 } as CloseEvent);
  }
}
