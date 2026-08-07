import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

interface FormFieldProps {
  label: string;
  htmlFor: string;
  error?: string;
  hint?: string;
  className?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * The shadcn `form` registry item is a no-op stub in this project's "base" style (no
 * react-hook-form wrapper ships with it) — forms are wired directly with `useForm` + plain
 * Label/Input/error-<p> via this shared wrapper instead of shadcn's Form/FormField.
 */
export function FormField({ label, htmlFor, error, hint, className, action, children }: FormFieldProps) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-center justify-between">
        <Label htmlFor={htmlFor}>{label}</Label>
        {action}
      </div>
      {children}
      {error ? (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}
