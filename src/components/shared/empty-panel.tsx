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
      <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border py-9 text-center">
        <span className="flex size-10 items-center justify-center rounded-full bg-secondary text-muted-foreground">
          <Icon className="size-4.5" />
        </span>
        <p className="max-w-xs text-[12.5px] leading-relaxed text-muted-foreground">{message}</p>
      </div>
    </section>
  );
}
