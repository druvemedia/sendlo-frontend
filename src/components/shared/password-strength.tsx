"use client";

import { motion } from "framer-motion";
import { Check, X } from "lucide-react";
import { PASSWORD_RULES, passwordScore, STRENGTH_LABELS, STRENGTH_COLORS } from "@/lib/validation";
import { cn } from "@/lib/utils";

export function PasswordStrength({ password }: { password: string }) {
  const score = passwordScore(password);
  const filled = password.length === 0 ? 0 : score + 1; // 1–4 segments once typing starts

  return (
    <div className="space-y-2 pt-1">
      <div className="flex items-center gap-3">
        <div className="flex flex-1 gap-1">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary">
              <motion.div
                className="h-full rounded-full"
                animate={{
                  width: i < filled ? "100%" : "0%",
                  backgroundColor: STRENGTH_COLORS[filled],
                }}
                transition={{ duration: 0.25, ease: "easeOut" }}
              />
            </div>
          ))}
        </div>
        {password.length > 0 && (
          <motion.span
            key={STRENGTH_LABELS[filled]}
            initial={{ opacity: 0, y: -2 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-16 text-right text-xs font-medium"
            style={{ color: STRENGTH_COLORS[filled] }}
          >
            {STRENGTH_LABELS[filled]}
          </motion.span>
        )}
      </div>

      <ul className="grid grid-cols-1 gap-1 sm:grid-cols-3">
        {PASSWORD_RULES.map((rule) => {
          const passed = password.length > 0 && rule.test(password);
          return (
            <li
              key={rule.key}
              className={cn(
                "flex items-center gap-1.5 text-xs transition-colors",
                passed ? "text-success" : "text-muted-foreground"
              )}
            >
              {passed ? <Check className="size-3.5 shrink-0" /> : <X className="size-3.5 shrink-0 opacity-40" />}
              {rule.label}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
