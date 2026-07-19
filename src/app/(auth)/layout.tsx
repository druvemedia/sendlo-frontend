import Link from "next/link";
import { MessageCircle, Zap, LineChart } from "lucide-react";
import { Logo } from "@/components/shared/logo";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { GuestRoute } from "@/components/auth/guest-route";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <GuestRoute>
      <AuthLayoutContent>{children}</AuthLayoutContent>
    </GuestRoute>
  );
}

function AuthLayoutContent({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-[#04101d] p-10 text-white lg:flex">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_20%_10%,color-mix(in_oklch,var(--primary)_35%,transparent),transparent)]" />
        <div className="pointer-events-none absolute -bottom-24 -right-24 size-96 rounded-full bg-primary/20 blur-3xl" />

        <Link href="/" className="relative z-10">
          <Logo className="text-white [&>div:first-child]:bg-white [&>div:first-child]:text-[#04101d]" />
        </Link>

        <div className="relative z-10 flex flex-col gap-8">
          <blockquote className="max-w-md text-2xl leading-snug font-medium text-balance">
            &ldquo;Sendlo replaced three hours a day of manually replying to comments. My
            conversion rate nearly doubled.&rdquo;
          </blockquote>
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-full bg-white/15" />
            <div>
              <p className="text-sm font-medium">Priya Nair</p>
              <p className="text-xs text-white/60">@priya.designs</p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 border-t border-white/10 pt-8">
            {[
              { icon: Zap, label: "Instant DMs" },
              { icon: MessageCircle, label: "Smart keywords" },
              { icon: LineChart, label: "Real analytics" },
            ].map((f) => (
              <div key={f.label} className="flex flex-col items-start gap-2">
                <f.icon className="size-5 text-primary" strokeWidth={1.75} />
                <span className="text-xs text-white/70">{f.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-col">
        <div className="flex items-center justify-between p-6 lg:justify-end">
          <Link href="/" className="lg:hidden">
            <Logo />
          </Link>
          <ThemeToggle />
        </div>
        <div className="flex flex-1 items-center justify-center px-6 pb-16">
          <div className="w-full max-w-sm">{children}</div>
        </div>
      </div>
    </div>
  );
}
