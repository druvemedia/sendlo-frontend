"use client";

import { useMe } from "@/hooks/auth/useMe";
import { useInstagramStatus } from "@/hooks/instagram/useInstagramStatus";
import { useAutomations } from "@/hooks/automation/useAutomations";

function timeOfDayGreeting(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export function Greeting() {
  const { data: user } = useMe();
  const { data: igStatus } = useInstagramStatus();
  const { data: automations } = useAutomations();

  const now = new Date();
  const dateLabel = now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  const firstName = user?.name?.split(" ")[0] ?? "";

  const checks = user
    ? [user.email_verified, user.phone_verified, Boolean(igStatus?.connected), Boolean(automations?.length)]
    : [];
  const attentionCount = checks.filter((c) => !c).length;

  const subtitle = !user
    ? ""
    : attentionCount === 0
      ? "Everything is running smoothly today."
      : `${attentionCount} thing${attentionCount === 1 ? "" : "s"} need${attentionCount === 1 ? "s" : ""} your attention.`;

  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{dateLabel}</p>
      <h1 className="mt-1 text-[26px] font-semibold tracking-tight text-balance">
        {timeOfDayGreeting(now.getHours())}
        {firstName ? `, ${firstName}` : ""} 👋
      </h1>
      {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
    </div>
  );
}
