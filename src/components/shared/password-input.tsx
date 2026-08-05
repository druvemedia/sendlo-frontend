import type { ComponentProps } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface PasswordInputProps extends Omit<ComponentProps<typeof Input>, "type"> {
  visible: boolean;
  onToggleVisible: () => void;
}

// Visibility is controlled by the caller (not internal state) so a sibling
// "confirm password" field can mirror the same toggle without its own button —
// see set-password-form.tsx / reset-password-form.tsx.
export function PasswordInput({ visible, onToggleVisible, className, ...props }: PasswordInputProps) {
  return (
    <div className="relative">
      <Input type={visible ? "text" : "password"} className={cn("pr-9", className)} {...props} />
      <button
        type="button"
        onClick={onToggleVisible}
        className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-muted-foreground hover:text-foreground"
        aria-label={visible ? "Hide password" : "Show password"}
      >
        {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}
