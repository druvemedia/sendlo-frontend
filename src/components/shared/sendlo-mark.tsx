import Image from "next/image";
import { cn } from "@/lib/utils";

/** The brand mark — the real logo (public/logo.jpg), rounded to a badge. Used everywhere the app
 * previously showed a plain "S" letter placeholder (auth screens, sidebar, mobile nav, Instagram
 * OAuth callback). */
export function SendloMark({ className }: { className?: string }) {
  return (
    <span className={cn("relative block shrink-0 overflow-hidden rounded-[8px]", className)}>
      <Image src="/logo.jpg" alt="Sendlo" fill sizes="40px" className="object-cover" priority />
    </span>
  );
}
