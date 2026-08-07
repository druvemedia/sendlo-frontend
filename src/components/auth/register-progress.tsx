/** Purely emotional — deliberately not wired to registrationStore's real step (per spec). */
export function RegisterProgress() {
  return (
    <div className="space-y-2">
      <p className="text-[13px] font-medium">Create Workspace</p>
      <div className="flex items-center gap-1.5">
        <span className="size-2 rounded-full bg-primary" />
        <span className="h-px flex-1 bg-border" />
        <span className="size-2.5 rounded-full border-2 border-border" />
      </div>
      <p className="text-xs text-muted-foreground">Step 1 of your journey</p>
    </div>
  );
}
