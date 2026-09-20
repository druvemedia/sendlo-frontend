"use client";

import { useCallback } from "react";
import { useMutation } from "@tanstack/react-query";
import { gmb } from "@/api/gmb";

/**
 * Only ever a full-page navigation — never a background fetch. Allowed: an absolute `https:` URL
 * (Google's consent screen), or a same-origin relative path (e.g. `/gmb/callback?gmb=connected`, used
 * by mocked/e2e flows). Everything else is refused: absolute `http:` to any origin, non-http(s)
 * schemes (`javascript:`, `data:`, `blob:`, `file:`…), malformed values, and anything that would
 * resolve to a different origin (protocol-relative `//host`, backslash tricks, tab/newline splices).
 */
function isSafeAuthorizationUrl(url: unknown): url is string {
  if (typeof url !== "string" || url === "" || /[\u0000-\u001f\u007f\s]/.test(url)) return false;

  if (url.startsWith("/")) {
    if (url.startsWith("//") || url.startsWith("/\\")) return false;
    try {
      return new URL(url, window.location.origin).origin === window.location.origin;
    } catch {
      return false;
    }
  }

  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Starts the Google OAuth flow: `POST /gmb/oauth/connect`, then a browser navigation to the returned
 * `authorization_url`. The backend's `GET /gmb/oauth/callback` is hit by Google's redirect directly —
 * this app never fetches it (contract §3). The mutation is never retried automatically.
 */
export function useConnectGmb() {
  const mutation = useMutation({
    mutationFn: () => gmb.connectOauth({ platform: "web" }),
    retry: false,
    onSuccess: ({ authorization_url }) => {
      if (isSafeAuthorizationUrl(authorization_url)) {
        window.location.assign(authorization_url);
      }
    },
  });

  const { mutate } = mutation;
  const start = useCallback(() => mutate(), [mutate]);
  return { start, isPending: mutation.isPending, error: mutation.error };
}
