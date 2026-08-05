import type { LucideIcon } from "lucide-react";

interface AuthStepHeaderProps {
  icon: LucideIcon;
  title: React.ReactNode;
  description: React.ReactNode;
}

// The icon-in-rounded-square + heading + description block repeated across
// every auth-flow step screen (otp, forgot-password, reset-password,
// add-identifier, set-password).
export function AuthStepHeader({ icon: Icon, title, description }: AuthStepHeaderProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex size-11 items-center justify-center rounded-2xl bg-primary/10">
        <Icon className="size-5 text-primary" strokeWidth={1.75} />
      </div>
      <h1 className="mt-2 font-heading text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="text-sm text-muted-foreground">{description}</p>
    </div>
  );
}
