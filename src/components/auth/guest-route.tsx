"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/auth.store";

// Guards every (auth) route (login/signup/forgot-password/...) — redirects an
// already-authenticated user straight to the dashboard instead of showing
// them a login form. Guide §04 §8.
export function GuestRoute({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const status = useAuthStore((s) => s.status);
  const isHydrated = useAuthStore((s) => s.isHydrated);

  useEffect(() => {
    if (isHydrated && status === "authenticated") {
      router.replace("/dashboard");
    }
  }, [isHydrated, status, router]);

  return <>{children}</>;
}
