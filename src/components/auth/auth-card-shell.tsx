"use client";

import { motion } from "framer-motion";

export function AuthCardShell({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
      className="rounded-[24px] border border-border/70 bg-card p-7 shadow-[0_1px_2px_rgba(17,24,39,0.04),0_20px_50px_-12px_rgba(17,24,39,0.12)] sm:p-10"
    >
      {children}
    </motion.div>
  );
}
