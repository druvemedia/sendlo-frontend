import { LucideIcon } from "lucide-react";

interface EmptyPanelProps {
  icon: LucideIcon;
  title: string;
  message: string;
  children?: React.ReactNode;
}

/**
 * Shared shell for sections with no backend data source today (Today's Business, Recent Activity,
 * AI Suggestions). Copy is worded around build status, never usage — "isn't live yet" not "no
 * activity yet" — since nothing the user does will make these appear before the backend exists.
 */
export function EmptyPanel({ icon: Icon, title, message, children }: EmptyPanelProps) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-[15px] font-semibold tracking-tight">{title}</h2>
      </div>
      {children}
      <div className="flex items-start gap-3 rounded-xl bg-secondary/60 p-4">
        <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <p className="text-[13px] leading-relaxed text-muted-foreground">{message}</p>
      </div>
    </section>
  );
}
