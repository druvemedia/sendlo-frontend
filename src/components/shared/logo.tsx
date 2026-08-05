import Image from "next/image";
import { cn } from "@/lib/utils";

export function Logo({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2 font-heading font-semibold tracking-tight", className)}>
      <Image
        src="/logo.jpg"
        alt="Sendlo"
        width={28}
        height={28}
        className="size-7 shrink-0 rounded-lg"
        priority
      />
      <span className="text-[1.05rem]">Sendlo</span>
    </div>
  );
}
