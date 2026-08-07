"use client";

import { motion } from "framer-motion";
import { Camera, MessageCircle, Star, Sparkles } from "lucide-react";

const float = (delay: number) => ({
  animate: { y: [0, -10, 0] },
  transition: { duration: 5, repeat: Infinity, ease: "easeInOut" as const, delay },
});

/** Custom "Instagram → AI → WhatsApp" illustration — no stock art, everything inline SVG/CSS. */
export function BrandIllustration() {
  return (
    <div className="relative mx-auto h-[300px] w-[300px]">
      <svg viewBox="0 0 300 300" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <defs>
          <linearGradient id="flowLine" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#0092FE" stopOpacity="0" />
            <stop offset="50%" stopColor="#0092FE" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#0092FE" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M 92 78 Q 130 120 138 148"
          fill="none"
          stroke="url(#flowLine)"
          strokeWidth="2"
          strokeDasharray="5 7"
          className="animate-flow"
        />
        <path
          d="M 168 158 Q 200 195 220 224"
          fill="none"
          stroke="url(#flowLine)"
          strokeWidth="2"
          strokeDasharray="5 7"
          className="animate-flow"
          style={{ animationDelay: "0.6s" }}
        />
        <path
          d="M 178 128 Q 205 95 226 74"
          fill="none"
          stroke="url(#flowLine)"
          strokeWidth="2"
          strokeDasharray="5 7"
          className="animate-flow"
          style={{ animationDelay: "1.2s" }}
        />
      </svg>

      {/* AI core */}
      <div
        className="absolute left-1/2 top-1/2 flex size-24 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full"
        style={{
          background: "radial-gradient(circle at 35% 30%, #4FB6FF, #0092FE 60%, #0072C6)",
          boxShadow: "0 0 0 8px rgba(0,146,254,0.08), 0 0 40px rgba(0,146,254,0.35)",
        }}
      >
        <Sparkles className="size-8 text-white" strokeWidth={1.75} />
      </div>

      <motion.div {...float(0)} className="absolute left-2 top-12 w-[148px] rounded-2xl border border-border bg-card/90 p-3 shadow-lg backdrop-blur-sm">
        <div className="flex items-center gap-2">
          <span className="flex size-7 items-center justify-center rounded-full" style={{ background: "linear-gradient(155deg,#F58529,#DD2A7B,#8134AF)" }}>
            <Camera className="size-3.5 text-white" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[11.5px] font-semibold">New comment</p>
            <p className="truncate text-[10.5px] text-muted-foreground">&quot;Do you deliver?&quot;</p>
          </div>
        </div>
      </motion.div>

      <motion.div {...float(1.1)} className="absolute bottom-8 right-0 w-[152px] rounded-2xl border border-border bg-card/90 p-3 shadow-lg backdrop-blur-sm">
        <div className="flex items-center gap-2">
          <span className="flex size-7 items-center justify-center rounded-full bg-[#25D366]">
            <MessageCircle className="size-3.5 text-white" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[11.5px] font-semibold">Reply sent</p>
            <p className="truncate text-[10.5px] text-muted-foreground">Sent instantly</p>
          </div>
        </div>
      </motion.div>

      <motion.div {...float(0.6)} className="absolute right-2 top-6 flex items-center gap-1.5 rounded-full border border-border bg-card/90 px-3 py-1.5 shadow-md backdrop-blur-sm">
        <Star className="size-3.5 fill-warning text-warning" />
        <span className="text-[11px] font-medium">Review replied</span>
      </motion.div>

      <style jsx>{`
        @keyframes flow {
          to {
            stroke-dashoffset: -24;
          }
        }
        .animate-flow {
          animation: flow 1.4s linear infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .animate-flow {
            animation: none;
          }
        }
      `}</style>
    </div>
  );
}
