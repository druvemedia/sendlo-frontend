import { Input } from "@/components/ui/input";
import { withoutCountryCode } from "@/lib/phone";
import { cn } from "@/lib/utils";

interface PhoneInputProps extends Omit<React.ComponentProps<typeof Input>, "type" | "value" | "onChange"> {
  id: string;
  value: string;
  onValueChange: (value: string) => void;
}

/** An Indian mobile number behind a fixed +91. Check what was typed with `checkIndianMobile`. */
export function PhoneInput({ id, onValueChange, className, ...props }: PhoneInputProps) {
  return (
    <div className="relative">
      <span
        id={`${id}-country`}
        className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-[15px] text-muted-foreground"
      >
        +91
      </span>
      <Input
        id={id}
        type="tel"
        autoComplete="tel"
        placeholder="98765 43210"
        aria-describedby={`${id}-country`}
        className={cn("pl-12", className)}
        onChange={(e) => onValueChange(withoutCountryCode(e.target.value))}
        {...props}
      />
    </div>
  );
}
