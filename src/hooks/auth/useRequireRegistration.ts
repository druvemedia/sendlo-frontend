import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useRegistrationStore } from "@/store/registration.store";

// Guards every step route after /signup (verify-otp, add-identifier,
// set-password) — a direct nav or a stale/expired registrationStore (session
// storage cleared, new tab) has nothing to resume, so bounce back to start.
export function useRequireRegistration() {
  const router = useRouter();
  const registrationId = useRegistrationStore((s) => s.registrationId);

  useEffect(() => {
    if (!registrationId) router.replace("/signup");
  }, [registrationId, router]);

  return registrationId;
}
