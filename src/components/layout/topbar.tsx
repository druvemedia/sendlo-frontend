"use client";

import { useRouter } from "next/navigation";
import { Search, Plus, Bell, Menu, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
  PopoverTitle,
  PopoverDescription,
} from "@/components/ui/popover";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { useMe } from "@/hooks/auth/useMe";
import { useAuth } from "@/providers/AuthProvider";

export function Topbar({ onMenuClick }: { onMenuClick?: () => void }) {
  const { data: user } = useMe();
  const { logout } = useAuth();
  const router = useRouter();
  const initial = user?.name?.charAt(0).toUpperCase() ?? "?";

  async function handleLogout() {
    await logout();
    router.push("/login");
  }

  return (
    <header className="sticky top-0 z-20 flex items-center gap-2 border-b border-border bg-background/95 px-4 py-3 backdrop-blur-sm sm:px-6">
      {onMenuClick && (
        <Button variant="outline" size="icon" className="lg:hidden" onClick={onMenuClick} aria-label="Open menu">
          <Menu className="size-4" />
        </Button>
      )}

      <Popover>
        <PopoverTrigger
          render={
            <button className="flex h-9 flex-1 max-w-sm items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm text-muted-foreground transition-colors hover:bg-secondary" />
          }
        >
          <Search className="size-4" />
          <span className="hidden sm:inline">Search…</span>
        </PopoverTrigger>
        <PopoverContent align="start">
          <PopoverTitle>Search will be available soon</PopoverTitle>
          <PopoverDescription>
            You&apos;ll be able to search customers, messages, and campaigns from here.
          </PopoverDescription>
        </PopoverContent>
      </Popover>

      <div className="ml-auto flex items-center gap-2">
        <Popover>
          <PopoverTrigger render={<Button variant="outline" size="icon" aria-label="Quick create" />}>
            <Plus className="size-4" />
          </PopoverTrigger>
          <PopoverContent align="end">
            <PopoverTitle>Quick Create will be available soon</PopoverTitle>
            <PopoverDescription>
              You&apos;ll be able to create Auto Replies, campaigns, and more from here.
            </PopoverDescription>
          </PopoverContent>
        </Popover>

        <Popover>
          <PopoverTrigger render={<Button variant="outline" size="icon" aria-label="Notifications" />}>
            <Bell className="size-4" />
          </PopoverTrigger>
          <PopoverContent align="end">
            <PopoverTitle>No notifications yet</PopoverTitle>
            <PopoverDescription>We&apos;ll let you know when something needs your attention.</PopoverDescription>
          </PopoverContent>
        </Popover>

        <ThemeToggle />

        <Popover>
          <PopoverTrigger
            render={<button aria-label="Account menu" className="rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50" />}
          >
            <Avatar>
              <AvatarImage src={user?.avatar_url ?? undefined} alt="" />
              <AvatarFallback>{initial}</AvatarFallback>
            </Avatar>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-56">
            <div className="px-1 pb-1">
              <p className="truncate text-sm font-medium">{user?.name}</p>
              <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
            </div>
            <button
              onClick={handleLogout}
              className="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-destructive transition-colors hover:bg-destructive/10"
            >
              <LogOut className="size-4" />
              Log out
            </button>
          </PopoverContent>
        </Popover>
      </div>
    </header>
  );
}
