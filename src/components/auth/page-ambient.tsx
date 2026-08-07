"use client";

import { motion } from "framer-motion";

/** Almost imperceptible page-wide drift, behind both the brand panel and the form column. */
export function PageAmbient() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <motion.div
        className="absolute left-1/3 top-0 size-[600px] rounded-full opacity-[0.05]"
        style={{ background: "radial-gradient(circle, #0092FE 0%, transparent 70%)" }}
        animate={{ x: [0, 30, 0], y: [0, 20, 0] }}
        transition={{ duration: 22, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="absolute bottom-0 right-1/4 size-[500px] rounded-full opacity-[0.04]"
        style={{ background: "radial-gradient(circle, #0092FE 0%, transparent 70%)" }}
        animate={{ x: [0, -24, 0], y: [0, -16, 0] }}
        transition={{ duration: 26, repeat: Infinity, ease: "easeInOut", delay: 2 }}
      />
    </div>
  );
}
