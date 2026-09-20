import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { server } from "../../../../test/msw/server";
import { GMB_BASE, envelope, errorEnvelope, makeQueryClient, setAuthenticated } from "@/test/gmb-test-utils";
import { useConnectGmb } from "@/hooks/gmb/useConnectGmb";

const assign = vi.fn();

function wrapper() {
  const client = makeQueryClient();
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

beforeEach(() => {
  assign.mockClear();
  vi.stubGlobal("location", { ...window.location, assign });
  setAuthenticated();
});
afterEach(() => vi.unstubAllGlobals());

describe("useConnectGmb", () => {
  it("POSTs /gmb/oauth/connect with the web platform, then navigates the browser to authorization_url", async () => {
    let body: unknown;
    server.use(
      http.post(`${GMB_BASE}/gmb/oauth/connect`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(envelope({ authorization_url: "https://accounts.google.com/o/oauth2/v2/auth?state=s" }));
      }),
    );

    const { result } = renderHook(() => useConnectGmb(), { wrapper: wrapper() });
    result.current.start();

    await waitFor(() => expect(assign).toHaveBeenCalledWith("https://accounts.google.com/o/oauth2/v2/auth?state=s"));
    expect(body).toEqual({ platform: "web" });
  });

  it("navigates to a same-origin relative URL (used by mocked/e2e flows)", async () => {
    server.use(
      http.post(`${GMB_BASE}/gmb/oauth/connect`, () =>
        HttpResponse.json(envelope({ authorization_url: "/gmb/callback?gmb=connected" })),
      ),
    );
    const { result } = renderHook(() => useConnectGmb(), { wrapper: wrapper() });
    result.current.start();
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/gmb/callback?gmb=connected"));
  });

  it.each([
    ["absolute http, external", "http://accounts.google.com/o/oauth2/v2/auth"],
    ["absolute http, same origin", "http://localhost:3000/gmb/callback"],
    ["javascript:", "javascript:alert(1)"],
    ["data:", "data:text/html,<script>alert(1)</script>"],
    ["blob:", "blob:https://accounts.google.com/uuid"],
    ["file:", "file:///etc/passwd"],
    ["ftp:", "ftp://accounts.google.com/x"],
    ["malformed", "not a url"],
    ["malformed https", "https://"],
    ["protocol-relative external", "//evil.example/steal"],
    ["backslash external", "/\\evil.example/steal"],
    ["tab-spliced external", "/\t/evil.example/steal"],
    ["newline-spliced javascript", "java\nscript:alert(1)"],
    ["empty", ""],
  ])("refuses to navigate to an unsafe authorization_url (%s)", async (_label, url) => {
    server.use(
      http.post(`${GMB_BASE}/gmb/oauth/connect`, () => HttpResponse.json(envelope({ authorization_url: url }))),
    );
    const { result } = renderHook(() => useConnectGmb(), { wrapper: wrapper() });
    result.current.start();
    await waitFor(() => expect(result.current.isPending).toBe(false));
    await new Promise((r) => setTimeout(r, 20));
    expect(assign).not.toHaveBeenCalled();
  });

  it("surfaces a failure and sends exactly one request — never retried automatically", async () => {
    let calls = 0;
    server.use(
      http.post(`${GMB_BASE}/gmb/oauth/connect`, () => {
        calls++;
        return HttpResponse.json(errorEnvelope("Too many requests", [{ code: "RATE_LIMITED", message: "x" }]), {
          status: 429,
        });
      }),
    );
    const { result } = renderHook(() => useConnectGmb(), { wrapper: wrapper() });
    result.current.start();
    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(calls).toBe(1);
    expect(assign).not.toHaveBeenCalled();
  });
});
