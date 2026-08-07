"use client";

import { motion } from "framer-motion";

/** Subtle drifting blue glow shapes behind the brand panel — quiet, not a loud hero gradient. */
export function AmbientGlow() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      <motion.div
        className="absolute -left-24 -top-24 size-[420px] rounded-full opacity-60"
        style={{ background: "radial-gradient(circle, rgba(0,146,254,0.16) 0%, transparent 70%)" }}
        animate={{ x: [0, 20, 0], y: [0, 14, 0] }}
        transition={{ duration: 14, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="absolute -bottom-32 -right-16 size-[380px] rounded-full opacity-50"
        style={{ background: "radial-gradient(circle, rgba(0,146,254,0.14) 0%, transparent 70%)" }}
        animate={{ x: [0, -16, 0], y: [0, -10, 0] }}
        transition={{ duration: 16, repeat: Infinity, ease: "easeInOut", delay: 1 }}
      />
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(circle at 1px 1px, rgba(17,24,39,0.035) 1px, transparent 0)",
          backgroundSize: "28px 28px",
          maskImage: "radial-gradient(ellipse 70% 60% at 50% 40%, black 0%, transparent 75%)",
        }}
      />
    </div>
  );
}
