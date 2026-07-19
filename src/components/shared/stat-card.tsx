import type { LucideIcon } from "lucide-react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface StatCardProps {
  label: string;
  value: string;
  delta?: number;
  trend?: "up" | "down" | "flat";
  icon?: LucideIcon;
  className?: string;
}

export function StatCard({ label, value, delta, trend = "flat", icon: Icon, className }: StatCardProps) {
  const isGood = trend === "up";
  const isBad = trend === "down";

  return (
    <Card className={cn("gap-3", className)}>
      <CardContent className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">{label}</span>
          {Icon && (
            <div className="flex size-8 items-center justify-center rounded-lg bg-accent">
              <Icon className="size-4 text-accent-foreground" strokeWidth={1.75} />
            </div>
          )}
        </div>
        <div className="flex items-baseline gap-2">
          <span className="font-heading text-2xl font-semibold tracking-tight">{value}</span>
          {typeof delta === "number" && (
            <span
              className={cn(
                "flex items-center gap-0.5 text-xs font-medium",
                isGood && "text-emerald-600 dark:text-emerald-400",
                isBad && "text-red-600 dark:text-red-400",
                !isGood && !isBad && "text-muted-foreground"
              )}
            >
              {isGood && <ArrowUpRight className="size-3.5" />}
              {isBad && <ArrowDownRight className="size-3.5" />}
              {!isGood && !isBad && <Minus className="size-3.5" />}
              {Math.abs(delta)}%
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
