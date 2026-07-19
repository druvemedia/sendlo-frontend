"use client";

import { useState } from "react";
import Image from "next/image";
import { useQuery } from "@tanstack/react-query";
import { LayoutGrid, List, MessageCircle, Heart, Zap } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/shared/empty-state";
import { instagramService } from "@/services/instagram.service";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

type Filter = "all" | "draft" | "published" | "automation";

export default function PostsPage() {
  const [view, setView] = useState<"grid" | "list">("grid");
  const [filter, setFilter] = useState<Filter>("all");

  const { data: posts, isLoading } = useQuery({
    queryKey: ["instagram-posts"],
    queryFn: instagramService.listPosts,
  });

  const filtered = posts?.filter((p) => {
    if (filter === "draft") return p.status === "draft";
    if (filter === "published") return p.status === "published";
    if (filter === "automation") return p.automationActive;
    return true;
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Posts"
        description="Browse your Instagram content and attach automations to any post."
        actions={
          <Tabs value={view} onValueChange={(v) => setView(v as "grid" | "list")}>
            <TabsList>
              <TabsTrigger value="grid">
                <LayoutGrid className="size-4" />
              </TabsTrigger>
              <TabsTrigger value="list">
                <List className="size-4" />
              </TabsTrigger>
            </TabsList>
          </Tabs>
        }
      />

      <Tabs value={filter} onValueChange={(v) => setFilter(v as Filter)}>
        <TabsList>
          <TabsTrigger value="all">All</TabsTrigger>
          <TabsTrigger value="draft">Draft</TabsTrigger>
          <TabsTrigger value="published">Published</TabsTrigger>
          <TabsTrigger value="automation">Automation Active</TabsTrigger>
        </TabsList>
      </Tabs>

      {isLoading && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="aspect-square rounded-lg" />
          ))}
        </div>
      )}

      {!isLoading && filtered?.length === 0 && (
        <EmptyState icon={LayoutGrid} title="No posts match this filter" description="Try a different filter." />
      )}

      {!isLoading && view === "grid" && filtered && filtered.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {filtered.map((post) => (
            <div key={post.id} className="group relative aspect-square overflow-hidden rounded-lg border border-border">
              <Image src={post.thumbnailUrl} alt={post.caption} fill sizes="300px" className="object-cover" unoptimized />
              <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/70 to-transparent p-2 text-white opacity-0 transition-opacity group-hover:opacity-100">
                <div className="flex items-center gap-2 text-xs">
                  <span className="flex items-center gap-1"><Heart className="size-3" />{formatNumber(post.stats.likes)}</span>
                  <span className="flex items-center gap-1"><MessageCircle className="size-3" />{formatNumber(post.stats.comments)}</span>
                </div>
              </div>
              <div className="absolute top-2 right-2 flex flex-col items-end gap-1">
                {post.automationActive && (
                  <Badge className="gap-1 bg-primary text-primary-foreground">
                    <Zap className="size-3" />
                  </Badge>
                )}
                {post.status === "draft" && <Badge variant="outline">Draft</Badge>}
              </div>
            </div>
          ))}
        </div>
      )}

      {!isLoading && view === "list" && filtered && filtered.length > 0 && (
        <div className="flex flex-col gap-2">
          {filtered.map((post) => (
            <div key={post.id} className="flex items-center gap-3 rounded-lg border border-border p-2.5">
              <div className="relative size-14 shrink-0 overflow-hidden rounded-lg">
                <Image src={post.thumbnailUrl} alt={post.caption} fill sizes="56px" className="object-cover" unoptimized />
              </div>
              <div className="flex-1 truncate">
                <p className="truncate text-sm font-medium">{post.caption}</p>
                <p className="text-xs text-muted-foreground">
                  {formatNumber(post.stats.likes)} likes · {formatNumber(post.stats.comments)} comments · {formatNumber(post.stats.reach)} reach
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {post.automationActive && <Badge className="bg-primary text-primary-foreground">Automated</Badge>}
                <Badge variant="outline" className={cn(post.status === "draft" && "text-muted-foreground")}>
                  {post.status}
                </Badge>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
