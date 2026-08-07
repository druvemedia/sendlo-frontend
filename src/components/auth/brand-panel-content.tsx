"use client";

import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { BrandIllustration } from "@/components/auth/brand-illustration";
import { RegisterIllustration } from "@/components/auth/register-illustration";
import { BuiltInIndia } from "@/components/auth/built-in-india";
import { RegisterProgress } from "@/components/auth/register-progress";

/**
 * The brand panel isn't static — it reads the route to tell the login-vs-register story
 * differently. /register and its sub-steps (verify, add-identifier, set-password) get the
 * "journey" framing; everything else (login, forgot/reset password) gets the "welcome back"
 * framing, since those all feel like returning to an existing workspace.
 */
export function BrandPanelContent() {
  const pathname = usePathname();
  const isRegisterFlow = pathname?.startsWith("/register") ?? false;
  const key = isRegisterFlow ? "register" : "login";

  return (
    <div className="flex flex-1 flex-col justify-between">
      <AnimatePresence mode="wait">
        <motion.div
          key={`${key}-hero`}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.3, ease: "easeOut" }}
          className="flex flex-1 flex-col items-center justify-center gap-10"
        >
          {isRegisterFlow ? <RegisterIllustration /> : <BrandIllustration />}

          <div className="max-w-sm text-center">
            {isRegisterFlow ? (
              <>
                <h2 className="text-[32px] font-semibold leading-[1.15] tracking-tight text-balance">
                  You&apos;re one step away from smarter customer conversations.
                </h2>
                <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
                  Create your workspace and let Sendlo handle customer engagement while you focus
                  on growing your business.
                </p>
              </>
            ) : (
              <>
                <h2 className="text-[32px] font-semibold leading-[1.15] tracking-tight text-balance">
                  Every customer deserves an instant reply.
                </h2>
                <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
                  Manage Instagram, WhatsApp, and Google Reviews from one intelligent workspace
                  designed for local businesses.
                </p>
              </>
            )}
          </div>
        </motion.div>
      </AnimatePresence>

      <AnimatePresence mode="wait">
        <motion.div
          key={`${key}-foot`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3, ease: "easeOut", delay: 0.05 }}
        >
          {isRegisterFlow ? <RegisterProgress /> : <BuiltInIndia />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
