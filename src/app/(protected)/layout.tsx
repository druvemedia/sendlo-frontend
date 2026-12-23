"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/authStore";
import { useMe } from "@/hooks/auth/useMe";
import { FullScreenSpinner } from "@/components/shared/full-screen-spinner";
import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import { MobileNavDrawer } from "@/components/layout/mobile-nav-drawer";
import { NotificationRealtime } from "@/components/notifications/notification-realtime";

export default function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const status = useAuthStore((s) => s.status);
  // Not waited for: signing in goes to /welcome directly, so this only catches someone who left it unfinished.
  const onboarding = useMe().data?.onboarding_required ?? false;
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/login");
    else if (onboarding) router.replace("/welcome");
  }, [status, onboarding, router]);

  if (status !== "authenticated" || onboarding) return <FullScreenSpinner />;

  return (
    <div className="flex min-h-screen bg-background">
      <NotificationRealtime />
      <Sidebar />
      <MobileNavDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onMenuClick={() => setDrawerOpen(true)} />
        <main className="flex-1">{children}</main>
      </div>
    </div>
  );
}
