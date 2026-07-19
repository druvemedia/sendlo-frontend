"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Search, Users } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { contactsService } from "@/services/contacts.service";
import { formatDate, formatNumber } from "@/lib/format";

function exportCsv(rows: { username: string; totalMessages: number; automationsTriggered: number }[]) {
  const header = "username,total_messages,automations_triggered\n";
  const body = rows.map((r) => `${r.username},${r.totalMessages},${r.automationsTriggered}`).join("\n");
  const blob = new Blob([header + body], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "sendlo-contacts.csv";
  a.click();
  URL.revokeObjectURL(url);
}

export default function ContactsPage() {
  const [search, setSearch] = useState("");
  const [tagFilter, setTagFilter] = useState("all");

  const { data: contacts, isLoading } = useQuery({
    queryKey: ["contacts"],
    queryFn: contactsService.list,
  });

  const filtered = useMemo(() => {
    return contacts?.filter((c) => {
      const matchesSearch = c.username.toLowerCase().includes(search.toLowerCase());
      const matchesTag = tagFilter === "all" || c.tags.includes(tagFilter);
      return matchesSearch && matchesTag;
    });
  }, [contacts, search, tagFilter]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Contacts"
        description="Everyone who has interacted with your automations."
        actions={
          <Button variant="outline" onClick={() => filtered && exportCsv(filtered)}>
            <Download className="size-4" />
            Export CSV
          </Button>
        }
      />

      <div className="flex flex-wrap gap-2">
        <div className="relative w-full max-w-xs">
          <Search className="absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by username"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8"
          />
        </div>
        <Select value={tagFilter} onValueChange={(value) => setTagFilter(value ?? "all")}>
          <SelectTrigger className="w-40">
            <SelectValue placeholder="Filter by tag" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All tags</SelectItem>
            <SelectItem value="customer">Customer</SelectItem>
            <SelectItem value="lead">Lead</SelectItem>
            <SelectItem value="engaged">Engaged</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {isLoading && (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full rounded-lg" />
          ))}
        </div>
      )}

      {!isLoading && filtered?.length === 0 && (
        <EmptyState icon={Users} title="No contacts found" description="Try a different search or filter." />
      )}

      {!isLoading && filtered && filtered.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Contact</TableHead>
                <TableHead>Tags</TableHead>
                <TableHead>First interaction</TableHead>
                <TableHead>Last interaction</TableHead>
                <TableHead className="text-right">Messages</TableHead>
                <TableHead className="text-right">Automations</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((contact) => (
                <TableRow key={contact.id}>
                  <TableCell>
                    <div className="flex items-center gap-2.5">
                      <Avatar className="size-7">
                        <AvatarImage src={contact.avatarUrl} alt={contact.username} />
                        <AvatarFallback>{contact.username[0]}</AvatarFallback>
                      </Avatar>
                      <span className="text-sm font-medium">@{contact.username}</span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      {contact.tags.map((tag) => (
                        <Badge key={tag} variant="outline" className="capitalize">
                          {tag}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{formatDate(contact.firstInteraction)}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{formatDate(contact.lastInteraction)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatNumber(contact.totalMessages)}</TableCell>
                  <TableCell className="text-right tabular-nums">{contact.automationsTriggered}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
