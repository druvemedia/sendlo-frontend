"use client";

import { useEffect, useRef, useState } from "react";

/** A live countdown in seconds — used for the OTP resend cooldown (docs §12.3, 60s default). */
export function useCountdown() {
  const [remaining, setRemaining] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  function start(fromSeconds: number) {
    setRemaining(fromSeconds);
  }

  useEffect(() => {
    if (remaining <= 0) return;
    intervalRef.current = setInterval(() => {
      setRemaining((r) => Math.max(0, r - 1));
    }, 1000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining > 0]);

  return { remaining, start, isActive: remaining > 0 };
}
