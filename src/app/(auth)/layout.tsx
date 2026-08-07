import Link from "next/link";
import { AmbientGlow } from "@/components/auth/ambient-glow";
import { PageAmbient } from "@/components/auth/page-ambient";
import { AuthCardShell } from "@/components/auth/auth-card-shell";
import { BrandPanelContent } from "@/components/auth/brand-panel-content";

function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5">
      <span className="flex size-7 items-center justify-center rounded-[8px] bg-gradient-to-br from-primary to-[#0072C6] text-sm font-bold text-primary-foreground">
        S
      </span>
      <span className="text-[15px] font-semibold tracking-tight">Sendlo</span>
    </Link>
  );
}

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative grid min-h-screen lg:grid-cols-[2fr_3fr]">
      <PageAmbient />

      {/* Brand panel — left, light, glassmorphic, state-aware */}
      <div className="relative hidden overflow-hidden bg-background lg:flex lg:flex-col">
        <AmbientGlow />
        <div className="relative z-10 flex h-full flex-col p-12">
          <Logo />
          <BrandPanelContent />
        </div>
      </div>

      {/* Auth card — right */}
      <div className="relative flex flex-col items-center justify-center px-6 py-12 sm:px-12">
        <div className="mb-8 lg:hidden">
          <Logo />
        </div>
        <div className="w-full max-w-[440px]">
          <AuthCardShell>{children}</AuthCardShell>
        </div>
      </div>
    </div>
  );
}
