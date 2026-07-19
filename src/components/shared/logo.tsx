import { cn } from "@/lib/utils";

export function Logo({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2 font-heading font-semibold tracking-tight", className)}>
      <div className="flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <svg viewBox="0 0 24 24" fill="none" className="size-4">
          <path
            d="M4 12L20 4L14 20L11 13L4 12Z"
            fill="currentColor"
          />
        </svg>
      </div>
      <span className="text-[1.05rem]">Sendlo</span>
    </div>
  );
}
