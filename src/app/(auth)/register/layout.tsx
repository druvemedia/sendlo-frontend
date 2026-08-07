"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useRegistrationStore, RegistrationFlowStep } from "@/store/registrationStore";

const STEP_PATH: Record<RegistrationFlowStep, string> = {
  start: "/register",
  verify_otp: "/register/verify",
  add_missing_identifier: "/register/add-identifier",
  set_password: "/register/set-password",
  done: "/register",
};

/**
 * Keeps the URL in sync with registrationStore's finite-state-machine step (docs
 * §4.2/§7.3) — a direct link or a refresh always lands on the right screen for wherever
 * the in-progress registration_id actually is, and a step with no active registration_id
 * bounces back to step 1.
 */
export default function RegisterLayout({ children }: { children: React.ReactNode }) {
  const step = useRegistrationStore((s) => s.step);
  const registrationId = useRegistrationStore((s) => s.registrationId);
  const pathname = usePathname();
  const router = useRouter();

  // registrationStore's sessionStorage rehydration is async — without waiting for it, this
  // guard would see registrationId: null for one tick on every mount (including a mid-flow
  // refresh on /register/verify) and wrongly bounce the user back to step 1.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    if (useRegistrationStore.persist.hasHydrated()) {
      setHydrated(true);
      return;
    }
    return useRegistrationStore.persist.onFinishHydration(() => setHydrated(true));
  }, []);

  useEffect(() => {
    if (!hydrated || step === "done") return;
    const expected = registrationId ? STEP_PATH[step] : "/register";
    if (pathname !== expected) router.replace(expected);
  }, [hydrated, step, registrationId, pathname, router]);

  if (!hydrated) {
    return (
      <div className="flex h-40 items-center justify-center">
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      </div>
    );
  }
  return <>{children}</>;
}
