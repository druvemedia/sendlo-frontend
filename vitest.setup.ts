import "@testing-library/jest-dom/vitest";
import { createElement } from "react";
import { afterAll, afterEach, beforeAll, vi } from "vitest";
import { cleanup } from "@testing-library/react";
import { server } from "./test/msw/server";
import { installWebLocks } from "./test/web-locks";

// `next/link` needs the App Router context; in unit tests render it as a plain <a>.
vi.mock("next/link", () => ({
  __esModule: true,
  default: ({ href, children, ...rest }: { href: unknown; children: unknown }) =>
    createElement("a", { href: typeof href === "string" ? href : "#", ...rest }, children as never),
}));

// jsdom has no PointerEvent; base-ui's Checkbox/Select construct one on click.
if (typeof window !== "undefined" && !("PointerEvent" in window)) {
  class PointerEventPolyfill extends MouseEvent {
    constructor(type: string, params: PointerEventInit = {}) {
      super(type, params);
    }
  }
  // @ts-expect-error assigning a polyfill
  window.PointerEvent = PointerEventPolyfill;
  // @ts-expect-error assigning a polyfill
  globalThis.PointerEvent = PointerEventPolyfill;
}
if (typeof Element !== "undefined" && !Element.prototype.hasPointerCapture) {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.releasePointerCapture = () => {};
}

installWebLocks();

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => {
  cleanup();
  server.resetHandlers();
});
afterAll(() => server.close());
