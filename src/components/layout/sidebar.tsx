"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import { NAV_GROUPS, isWorkspaceRoute } from "@/components/layout/nav-items";
import { useMe } from "@/hooks/auth/useMe";
import { SendloMark } from "@/components/shared/sendlo-mark";
import { cn } from "@/lib/utils";

function Logo({ collapsed }: { collapsed: boolean }) {
  return (
    <Link href="/dashboard" className={cn("flex items-center gap-2.5", collapsed ? "justify-center px-0" : "px-2")}>
      <SendloMark className="size-7" />
      {!collapsed && <span className="text-[15px] font-semibold tracking-tight">Sendlo</span>}
    </Link>
  );
}

export function SidebarNav({ collapsed = false }: { collapsed?: boolean }) {
  const pathname = usePathname();

  return (
    <nav className="flex flex-col gap-5">
      {NAV_GROUPS.map((group) => (
        <div key={group.label}>
          {!collapsed && (
            <div className="mb-1.5 px-3 text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
              {group.label}
            </div>
          )}
          <div className="flex flex-col gap-0.5">
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = item.enabled && pathname?.startsWith(item.href);

              if (collapsed) {
                const iconEl = (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "flex size-9 items-center justify-center rounded-lg transition-colors",
                      active
                        ? "bg-accent text-primary"
                        : item.enabled
                          ? "text-foreground hover:bg-secondary"
                          : "text-muted-foreground/50"
                    )}
                  >
                    <Icon className="size-4 shrink-0" />
                  </span>
                );
                const railLabel = item.enabled ? item.label : `${item.label} — Planned`;
                return (
                  <Tooltip key={item.href}>
                    <TooltipTrigger
                      render={
                        item.enabled ? (
                          <Link href={item.href} aria-label={railLabel} className="flex justify-center" />
                        ) : (
                          <div className="flex justify-center" role="img" aria-label={railLabel} />
                        )
                      }
                    >
                      {iconEl}
                    </TooltipTrigger>
                    <TooltipContent side="right">{item.label}{!item.enabled && " — Planned"}</TooltipContent>
                  </Tooltip>
                );
              }

              const content = (
                <>
                  <Icon className="size-4 shrink-0" />
                  <span className="flex-1 truncate">{item.label}</span>
                  {!item.enabled && (
                    <Badge variant="outline" className="text-[10px] text-muted-foreground">
                      Planned
                    </Badge>
                  )}
                </>
              );
              const rowClass = cn(
                "flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13.5px] font-medium transition-colors",
                active
                  ? "bg-accent text-primary"
                  : item.enabled
                    ? "text-foreground hover:bg-secondary"
                    : "cursor-default text-muted-foreground/70"
              );
              return item.enabled ? (
                <Link key={item.href} href={item.href} className={rowClass}>
                  {content}
                </Link>
              ) : (
                <div key={item.href} className={rowClass}>
                  {content}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

function UserChip({ collapsed }: { collapsed: boolean }) {
  const { data: user } = useMe();
  const initial = user?.name?.charAt(0).toUpperCase() ?? "?";

  if (collapsed) {
    return (
      <Tooltip>
        <TooltipTrigger render={<div className="flex justify-center py-1" />}>
          <Avatar size="sm">
            <AvatarImage src={user?.avatar_url ?? undefined} alt="" />
            <AvatarFallback>{initial}</AvatarFallback>
          </Avatar>
        </TooltipTrigger>
        <TooltipContent side="right">{user?.name ?? "…"}</TooltipContent>
      </Tooltip>
    );
  }

  return (
    <div className="flex items-center gap-2.5 rounded-lg px-3 py-2">
      <Avatar size="sm">
        <AvatarFallback>{initial}</AvatarFallback>
      </Avatar>
      <div className="min-w-0">
        <p className="truncate text-[13px] font-medium leading-tight">{user?.name ?? "…"}</p>
        <p className="truncate text-[11.5px] text-muted-foreground">{user?.email ?? ""}</p>
      </div>
    </div>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const collapsed = isWorkspaceRoute(pathname);

  return (
    <aside
      className={cn(
        "sticky top-0 hidden h-screen shrink-0 flex-col border-r border-border bg-card p-4 transition-[width] duration-200 lg:flex",
        collapsed ? "w-[72px] items-center px-2.5" : "w-[236px]"
      )}
    >
      <div className="mb-6 pt-1">
        <Logo collapsed={collapsed} />
      </div>
      <div className="w-full flex-1 overflow-y-auto overflow-x-hidden">
        <SidebarNav collapsed={collapsed} />
      </div>
      <div className="mt-4 w-full border-t border-border pt-3">
        <UserChip collapsed={collapsed} />
      </div>
    </aside>
  );
}
