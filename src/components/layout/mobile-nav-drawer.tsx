"use client";

import { AnimatePresence, motion } from "framer-motion";
import { X, LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { SidebarNav } from "@/components/layout/sidebar";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/providers/AuthProvider";

export function MobileNavDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { logout } = useAuth();
  const router = useRouter();

  async function handleLogout() {
    await logout();
    router.push("/login");
  }

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="fixed inset-0 z-40 bg-foreground/20 backdrop-blur-[2px] lg:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            className="fixed inset-y-0 left-0 z-50 flex w-[260px] flex-col bg-card p-4 shadow-2xl lg:hidden"
            initial={{ x: "-100%" }}
            animate={{ x: 0 }}
            exit={{ x: "-100%" }}
            transition={{ type: "tween", duration: 0.22, ease: "easeOut" }}
          >
            <div className="mb-6 flex items-center justify-between pt-1">
              <div className="flex items-center gap-2.5 px-2">
                <span className="flex size-7 items-center justify-center rounded-[8px] bg-gradient-to-br from-primary to-[#0072C6] text-sm font-bold text-primary-foreground">
                  S
                </span>
                <span className="text-[15px] font-semibold tracking-tight">Sendlo</span>
              </div>
              <Button variant="outline" size="icon" onClick={onClose} aria-label="Close menu">
                <X className="size-4" />
              </Button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <SidebarNav />
            </div>
            <div className="mt-4 border-t border-border pt-3">
              <button
                onClick={handleLogout}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13.5px] font-medium text-destructive hover:bg-destructive/10"
              >
                <LogOut className="size-4" />
                Log out
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
