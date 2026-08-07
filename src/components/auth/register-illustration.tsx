"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Camera, MessageCircle, Star, Sparkles, Check, BarChart3 } from "lucide-react";
import { cn } from "@/lib/utils";

const STEP_MS = 1700;
const TOTAL_STEPS = 4; // 0: nothing connected -> 3: all connected + dashboard live

function useCycle(steps: number, intervalMs: number) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setStep(steps - 1); // settle on the finished state, no looping
      return;
    }
    const id = setInterval(() => setStep((s) => (s + 1) % steps), intervalMs);
    return () => clearInterval(id);
  }, [steps, intervalMs]);

  return step;
}

function ChannelChip({
  connected,
  icon,
  label,
  sublabel,
  bg,
  className,
}: {
  connected: boolean;
  icon: React.ReactNode;
  label: string;
  sublabel: string;
  bg: string;
  className: string;
}) {
  return (
    <div className={cn("absolute w-[148px] rounded-2xl border border-border bg-card/90 p-3 shadow-lg backdrop-blur-sm transition-opacity duration-300", className, connected ? "opacity-100" : "opacity-60")}>
      <div className="flex items-center gap-2">
        <span
          className="relative flex size-7 shrink-0 items-center justify-center rounded-full transition-colors duration-300"
          style={{ background: connected ? bg : "var(--secondary)" }}
        >
          <span className={cn(connected ? "text-white" : "text-muted-foreground")}>{icon}</span>
          <AnimatePresence>
            {connected && (
              <motion.span
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0, opacity: 0 }}
                className="absolute -bottom-1 -right-1 flex size-3.5 items-center justify-center rounded-full bg-success text-white"
              >
                <Check className="size-2.5" strokeWidth={3} />
              </motion.span>
            )}
          </AnimatePresence>
        </span>
        <div className="min-w-0">
          <p className="truncate text-[11.5px] font-semibold">{label}</p>
          <p className="truncate text-[10.5px] text-muted-foreground">{connected ? sublabel : "Connecting…"}</p>
        </div>
      </div>
    </div>
  );
}

/** A looping "business enters Sendlo → channels connect → dashboard goes live" onboarding scene. */
export function RegisterIllustration() {
  const step = useCycle(TOTAL_STEPS, STEP_MS);
  const igConnected = step >= 1;
  const waConnected = step >= 2;
  const ggConnected = step >= 3;
  const dashboardLive = step >= 3;

  return (
    <div className="relative mx-auto h-[300px] w-[300px]">
      <svg viewBox="0 0 300 300" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <defs>
          <linearGradient id="flowLine2" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#0092FE" stopOpacity="0" />
            <stop offset="50%" stopColor="#0092FE" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#0092FE" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M 92 78 Q 130 120 138 148" fill="none" stroke="url(#flowLine2)" strokeWidth="2" strokeDasharray="5 7" className="animate-flow2" />
        <path d="M 168 158 Q 200 195 220 224" fill="none" stroke="url(#flowLine2)" strokeWidth="2" strokeDasharray="5 7" className="animate-flow2" style={{ animationDelay: "0.6s" }} />
        <path d="M 178 128 Q 205 95 226 74" fill="none" stroke="url(#flowLine2)" strokeWidth="2" strokeDasharray="5 7" className="animate-flow2" style={{ animationDelay: "1.2s" }} />
      </svg>

      <motion.div
        className="absolute left-1/2 top-1/2 flex size-24 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full"
        animate={{ scale: dashboardLive ? [1, 1.04, 1] : 1 }}
        transition={{ duration: 1.2, repeat: dashboardLive ? Infinity : 0 }}
        style={{
          background: "radial-gradient(circle at 35% 30%, #4FB6FF, #0092FE 60%, #0072C6)",
          boxShadow: "0 0 0 8px rgba(0,146,254,0.08), 0 0 40px rgba(0,146,254,0.35)",
        }}
      >
        <Sparkles className="size-8 text-white" strokeWidth={1.75} />
      </motion.div>

      <ChannelChip
        connected={igConnected}
        icon={<Camera className="size-3.5" />}
        label="Instagram"
        sublabel="Connected"
        bg="linear-gradient(155deg,#F58529,#DD2A7B,#8134AF)"
        className="left-2 top-12"
      />
      <ChannelChip
        connected={waConnected}
        icon={<MessageCircle className="size-3.5" />}
        label="WhatsApp"
        sublabel="Connected"
        bg="#25D366"
        className="bottom-8 right-0"
      />
      <ChannelChip
        connected={ggConnected}
        icon={<Star className="size-3.5" />}
        label="Google"
        sublabel="Connected"
        bg="linear-gradient(155deg,#4285F4,#34A853)"
        className="right-2 top-6"
      />

      <AnimatePresence>
        {dashboardLive && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.9 }}
            transition={{ duration: 0.35 }}
            className="absolute bottom-1 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full border border-border bg-card/90 px-3 py-1.5 shadow-md backdrop-blur-sm"
          >
            <BarChart3 className="size-3.5 text-success" />
            <span className="text-[11px] font-medium">Dashboard live</span>
          </motion.div>
        )}
      </AnimatePresence>

      <style jsx>{`
        @keyframes flow2 {
          to {
            stroke-dashoffset: -24;
          }
        }
        .animate-flow2 {
          animation: flow2 1.4s linear infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .animate-flow2 {
            animation: none;
          }
        }
      `}</style>
    </div>
  );
}
