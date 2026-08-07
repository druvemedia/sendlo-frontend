import { AlertCircle } from "lucide-react";

export function ErrorBanner({ message }: { message: React.ReactNode }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-[10px] border border-destructive/20 bg-destructive/5 px-3.5 py-3 text-sm text-destructive"
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}
