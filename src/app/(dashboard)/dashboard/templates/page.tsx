"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Copy, MessageSquareText, Plus, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { templatesService } from "@/services/templates.service";
import { formatDate } from "@/lib/format";
import type { DmTemplate } from "@/types/misc";

const CATEGORIES: { label: string; value: DmTemplate["category"] | "all" }[] = [
  { label: "All", value: "all" },
  { label: "Sales", value: "sales" },
  { label: "Lead Magnet", value: "lead-magnet" },
  { label: "Coupon", value: "coupon" },
  { label: "Course", value: "course" },
  { label: "General", value: "general" },
];

export default function TemplatesPage() {
  const [category, setCategory] = useState<string>("all");
  const queryClient = useQueryClient();

  const { data: templates, isLoading } = useQuery({
    queryKey: ["templates"],
    queryFn: templatesService.list,
  });

  const filtered = templates?.filter(
    (t) => !t.archived && (category === "all" || t.category === category)
  );

  async function handleDuplicate(id: string) {
    await templatesService.duplicate(id);
    queryClient.invalidateQueries({ queryKey: ["templates"] });
    toast.success("Template duplicated");
  }

  async function handleArchive(id: string) {
    await templatesService.archive(id);
    queryClient.invalidateQueries({ queryKey: ["templates"] });
    toast.success("Template archived");
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="DM Templates"
        description="Reusable message templates you can drop into any automation."
        actions={
          <Button onClick={() => toast("This would open the template editor.")}>
            <Plus className="size-4" />
            Create template
          </Button>
        }
      />

      <Tabs value={category} onValueChange={setCategory}>
        <TabsList>
          {CATEGORIES.map((c) => (
            <TabsTrigger key={c.value} value={c.value}>
              {c.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {isLoading && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-40 rounded-lg" />
          ))}
        </div>
      )}

      {!isLoading && filtered?.length === 0 && (
        <EmptyState
          icon={MessageSquareText}
          title="No templates in this category"
          description="Create a template to reuse across your automations."
        />
      )}

      {!isLoading && filtered && filtered.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((template) => (
            <Card key={template.id}>
              <CardContent className="flex flex-col gap-3">
                <div className="flex items-start justify-between">
                  <h3 className="font-heading text-sm font-semibold">{template.name}</h3>
                  <Badge variant="outline" className="capitalize">
                    {template.category.replace("-", " ")}
                  </Badge>
                </div>
                <p className="line-clamp-2 text-sm text-muted-foreground">{template.message}</p>
                <p className="text-xs text-muted-foreground/70">Updated {formatDate(template.updatedAt)}</p>
                <div className="flex gap-2 border-t border-border pt-3">
                  <Button variant="outline" size="sm" onClick={() => handleDuplicate(template.id)}>
                    <Copy className="size-3.5" />
                    Duplicate
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => handleArchive(template.id)}>
                    <Trash2 className="size-3.5" />
                    Archive
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
