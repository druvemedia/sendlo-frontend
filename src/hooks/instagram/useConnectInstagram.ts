"use client";

import { useMutation } from "@tanstack/react-query";
import { instagram } from "@/api/instagram";

/** Caller must do a full browser redirect to `authorization_url` on success — Meta's own consent
 * UI has to render, this can't happen via a background fetch. */
export function useConnectInstagram() {
  return useMutation({
    mutationFn: instagram.connect,
  });
}
