"use client";

import { useState } from "react";
import { Eye, EyeOff, TriangleAlert } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function PasswordInput({ className, onKeyUp, ...props }: React.ComponentProps<"input">) {
  const [visible, setVisible] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);

  return (
    <div className="space-y-1.5">
      <div className="relative">
        <Input
          type={visible ? "text" : "password"}
          className={cn("h-12 rounded-xl pr-11 text-[15px]", className)}
          onKeyUp={(e) => {
            if (typeof e.getModifierState === "function") {
              setCapsLockOn(e.getModifierState("CapsLock"));
            }
            onKeyUp?.(e);
          }}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          tabIndex={-1}
          aria-label={visible ? "Hide password" : "Show password"}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground hover:text-foreground"
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
      {capsLockOn && (
        <p className="flex items-center gap-1.5 text-xs text-warning">
          <TriangleAlert className="size-3.5" />
          Caps Lock is on
        </p>
      )}
    </div>
  );
}
