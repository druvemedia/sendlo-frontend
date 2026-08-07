"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/authStore";
import { FullScreenSpinner } from "@/components/shared/full-screen-spinner";

/** Splash — AuthProvider has already resolved auth state by the time this renders; just route. */
export default function SplashPage() {
  const status = useAuthStore((s) => s.status);
  const router = useRouter();

  useEffect(() => {
    if (status === "authenticated") router.replace("/dashboard");
    else if (status === "unauthenticated") router.replace("/login");
  }, [status, router]);

  return <FullScreenSpinner />;
}
