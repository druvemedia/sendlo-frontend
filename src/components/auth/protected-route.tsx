"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/auth.store";
import { Loader2 } from "lucide-react";

// Guards every (dashboard) route. Backend enforcement is the real gate (a
// missing/expired bearer token 401s at the API); this only prevents an
// unauthenticated user from seeing dashboard chrome flash before that 401
// round-trips. Guide §04 §8.
export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const status = useAuthStore((s) => s.status);
  const isHydrated = useAuthStore((s) => s.isHydrated);

  useEffect(() => {
    if (isHydrated && status === "unauthenticated") {
      router.replace("/login");
    }
  }, [isHydrated, status, router]);

  if (!isHydrated || status === "idle" || status === "authenticating") {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (status === "unauthenticated") return null;

  return <>{children}</>;
}
