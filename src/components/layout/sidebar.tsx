"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { NAV_GROUPS } from "@/components/layout/nav-items";
import { useMe } from "@/hooks/auth/useMe";
import { cn } from "@/lib/utils";

function Logo() {
  return (
    <Link href="/dashboard" className="flex items-center gap-2.5 px-2">
      <span className="flex size-7 items-center justify-center rounded-[8px] bg-gradient-to-br from-primary to-[#0072C6] text-sm font-bold text-primary-foreground">
        S
      </span>
      <span className="text-[15px] font-semibold tracking-tight">Sendlo</span>
    </Link>
  );
}

export function SidebarNav() {
  const pathname = usePathname();

  return (
    <nav className="flex flex-col gap-5">
      {NAV_GROUPS.map((group) => (
        <div key={group.label}>
          <div className="mb-1.5 px-3 text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
            {group.label}
          </div>
          <div className="flex flex-col gap-0.5">
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = item.enabled && pathname === item.href;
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

function UserChip() {
  const { data: user } = useMe();
  const initial = user?.name?.charAt(0).toUpperCase() ?? "?";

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
  return (
    <aside className="sticky top-0 hidden h-screen w-[236px] shrink-0 flex-col border-r border-border bg-card p-4 lg:flex">
      <div className="mb-6 pt-1">
        <Logo />
      </div>
      <div className="flex-1 overflow-y-auto">
        <SidebarNav />
      </div>
      <div className="mt-4 border-t border-border pt-3">
        <UserChip />
      </div>
    </aside>
  );
}
