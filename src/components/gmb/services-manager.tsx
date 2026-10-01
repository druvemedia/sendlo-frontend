"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog } from "@/components/reviews/confirm-dialog";
import { ErrorBanner } from "@/components/shared/error-banner";
import { FormField } from "@/components/shared/form-field";
import { GmbErrorState, GmbLoading } from "@/components/gmb/gmb-states";
import {
  useCreateOwnerServices,
  useDeleteOwnerService,
  useGmbServices,
  useUpdateOwnerService,
} from "@/hooks/gmb/useGmbServices";
import { gmbErrorMessage } from "@/lib/gmbErrors";
import {
  OWNER_SERVICE_DESCRIPTION_MAX,
  OWNER_SERVICE_NAME_MAX,
  OWNER_SERVICES_PER_REQUEST_MAX,
  parseServiceList,
  serviceSourceLabel,
} from "@/lib/gmbServices";
import type { GmbOwnerService, GmbServiceEntry, GmbServicesView } from "@/types/gmb";

/**
 * GMB-11G: "Services & offerings" — the services this business actually provides. Google services are shown
 * read-only (they come from the Google Business Profile and are replaced on every sync); services added here
 * are Sendlo data the owner manages, NEVER written to Google. Both feed Automatic topics and what Sendlo may
 * say the business offers. Reads/writes go through `useGmbServices` only; no direct `fetch` here.
 */
export function ServicesManager({ locationId }: { locationId: string }) {
  const query = useGmbServices(locationId);
  if (query.isPending) return <GmbLoading rows={2} label="Loading services" />;
  if (query.isError) return <GmbErrorState error={query.error} onRetry={() => query.refetch()} />;
  return <ServicesManagerInner locationId={locationId} view={query.data} />;
}

function ServicesManagerInner({ locationId, view }: { locationId: string; view: GmbServicesView }) {
  const create = useCreateOwnerServices(locationId);
  const update = useUpdateOwnerService(locationId);
  const remove = useDeleteOwnerService(locationId);
  const [summary, setSummary] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<GmbOwnerService | null>(null);
  const mutationError = create.error ?? update.error ?? remove.error;
  // Client-side courtesy only — the server enforces the same limit and duplicate rules.
  const remaining = Math.max(0, view.owner_services_limit - view.owner_services_count);
  const ownerNames = new Set(
    view.items.flatMap((e) => (e.owner_service ? [e.owner_service.name.toLowerCase()] : [])),
  );

  async function addItems(items: { name: string; description?: string | null }[], duplicatesInPaste: string[] = []) {
    setSummary(null);
    const result = await create.mutateAsync(items);
    const skipped = [...duplicatesInPaste, ...result.skipped.map((s) => s.name)];
    const added = result.created.length;
    setSummary(
      `Added ${added} service${added === 1 ? "" : "s"}.` +
        (skipped.length ? ` Skipped ${skipped.length} already in your list: ${skipped.join(", ")}.` : ""),
    );
  }

  return (
    <div className="space-y-4">
      {mutationError && <ErrorBanner message={gmbErrorMessage(mutationError)} />}

      {view.items.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No services yet. Add the services your business offers so Automatic series have topics to choose from.
        </p>
      ) : (
        <ul aria-label="Services" className="divide-y divide-border rounded-xl border border-border">
          {view.items.map((entry) => (
            <ServiceRow
              key={`${entry.source}:${entry.owner_service?.id ?? entry.name}`}
              entry={entry}
              busy={update.isPending || remove.isPending}
              onSave={(id, input) => update.mutateAsync({ id, input })}
              onToggle={(svc) => update.mutate({ id: svc.id, input: { active: !svc.active } })}
              onDelete={(svc) => setDeleting(svc)}
            />
          ))}
        </ul>
      )}

      <p className="text-[11px] text-muted-foreground">
        {view.eligible_for_auto_count} available for Automatic topics · {view.owner_services_count} of{" "}
        {view.owner_services_limit} added in Sendlo
      </p>

      {summary && (
        <p role="status" className="text-xs text-muted-foreground">
          {summary}
        </p>
      )}

      <AddServiceForm
        pending={create.isPending}
        atLimit={remaining === 0}
        limit={view.owner_services_limit}
        onAdd={(item) => addItems([item]).catch(() => undefined)}
      />
      <PasteServicesForm
        pending={create.isPending}
        remaining={remaining}
        limit={view.owner_services_limit}
        existing={ownerNames}
        onAdd={(names, duplicates) => addItems(names.map((name) => ({ name })), duplicates)}
      />

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete this service?"
        description={deleting ? `"${deleting.name}" will no longer be used for Automatic topics or in your posts.` : undefined}
        confirmLabel="Delete"
        destructive
        loading={remove.isPending}
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await remove.mutateAsync(deleting.id);
          } finally {
            setDeleting(null);
          }
        }}
      />
    </div>
  );
}

function ServiceRow({
  entry,
  busy,
  onSave,
  onToggle,
  onDelete,
}: {
  entry: GmbServiceEntry;
  busy: boolean;
  onSave: (id: string, input: { name: string; description: string | null }) => Promise<unknown>;
  onToggle: (svc: GmbOwnerService) => void;
  onDelete: (svc: GmbOwnerService) => void;
}) {
  const owned = entry.owner_service;
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(owned?.name ?? "");
  const [description, setDescription] = useState(owned?.description ?? "");

  if (owned && editing) {
    const idBase = `gmb-svc-edit-${owned.id}`;
    return (
      <li className="space-y-2 p-3">
        <FormField label="Service name" htmlFor={`${idBase}-name`}>
          <Input id={`${idBase}-name`} value={name} maxLength={OWNER_SERVICE_NAME_MAX} onChange={(e) => setName(e.target.value)} />
        </FormField>
        <FormField label="Description" htmlFor={`${idBase}-desc`} hint="Optional. Only facts about this service.">
          <Textarea
            id={`${idBase}-desc`}
            rows={2}
            value={description}
            maxLength={OWNER_SERVICE_DESCRIPTION_MAX}
            onChange={(e) => setDescription(e.target.value)}
          />
        </FormField>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="xs"
            disabled={busy || !name.trim()}
            onClick={async () => {
              try {
                await onSave(owned.id, { name: name.trim(), description: description.trim() || null });
                setEditing(false);
              } catch {
                /* the mutation's own error banner shows it */
              }
            }}
          >
            Save
          </Button>
          <Button type="button" size="xs" variant="ghost" onClick={() => setEditing(false)}>
            Cancel
          </Button>
        </div>
      </li>
    );
  }

  return (
    <li className="flex flex-col gap-2 p-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 space-y-1">
        <p className="break-words text-sm font-medium">{entry.name}</p>
        {entry.description && <p className="break-words text-xs text-muted-foreground">{entry.description}</p>}
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="outline">{serviceSourceLabel(entry.source)}</Badge>
          {!entry.eligible_for_auto && <Badge variant="secondary">Inactive — not used for posts</Badge>}
        </div>
      </div>
      {owned && (
        <div className="flex shrink-0 flex-wrap gap-1">
          <Button type="button" size="xs" variant="ghost" aria-label={`Edit ${owned.name}`} disabled={busy} onClick={() => setEditing(true)}>
            Edit
          </Button>
          <Button
            type="button"
            size="xs"
            variant="ghost"
            aria-label={`${owned.active ? "Deactivate" : "Activate"} ${owned.name}`}
            disabled={busy}
            onClick={() => onToggle(owned)}
          >
            {owned.active ? "Deactivate" : "Activate"}
          </Button>
          <Button type="button" size="xs" variant="ghost" aria-label={`Delete ${owned.name}`} disabled={busy} onClick={() => onDelete(owned)}>
            Delete
          </Button>
        </div>
      )}
    </li>
  );
}

function AddServiceForm({
  pending,
  atLimit,
  limit,
  onAdd,
}: {
  pending: boolean;
  atLimit: boolean;
  limit: number;
  onAdd: (item: { name: string; description: string | null }) => Promise<unknown>;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  return (
    <form
      className="space-y-2"
      aria-label="Add a service"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim()) return;
        await onAdd({ name: name.trim(), description: description.trim() || null });
        setName("");
        setDescription("");
      }}
    >
      <div className="grid gap-2 sm:grid-cols-2">
        <FormField label="Service name" htmlFor="gmb-svc-new-name">
          <Input
            id="gmb-svc-new-name"
            autoComplete="off"
            value={name}
            maxLength={OWNER_SERVICE_NAME_MAX}
            onChange={(e) => setName(e.target.value)}
          />
        </FormField>
        <FormField label="Description" htmlFor="gmb-svc-new-desc" hint="Optional. Only facts about this service.">
          <Input
            id="gmb-svc-new-desc"
            autoComplete="off"
            value={description}
            maxLength={OWNER_SERVICE_DESCRIPTION_MAX}
            onChange={(e) => setDescription(e.target.value)}
          />
        </FormField>
      </div>
      <Button type="submit" size="xs" disabled={pending || atLimit || !name.trim()}>
        {pending ? <Loader2 className="size-3 animate-spin" aria-hidden="true" /> : null}
        Add service
      </Button>
      {atLimit && (
        <p className="text-xs text-muted-foreground">
          You have reached the limit of {limit} services. Delete one to add another.
        </p>
      )}
    </form>
  );
}

function PasteServicesForm({
  pending,
  remaining,
  limit,
  existing,
  onAdd,
}: {
  pending: boolean;
  remaining: number;
  limit: number;
  /** Lower-cased names already in the owner's list — the server skips these, so they don't count. */
  existing: Set<string>;
  onAdd: (names: string[], duplicatesInPaste: string[]) => Promise<unknown>;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  if (!open) {
    return (
      <Button type="button" size="xs" variant="outline" onClick={() => setOpen(true)}>
        Paste a list
      </Button>
    );
  }

  return (
    <form
      className="space-y-2"
      aria-label="Paste a list of services"
      onSubmit={async (e) => {
        e.preventDefault();
        const parsed = parseServiceList(text);
        if (parsed.tooLong.length) {
          setProblem(`Each service name can be at most ${OWNER_SERVICE_NAME_MAX} characters.`);
          return;
        }
        if (parsed.names.length > OWNER_SERVICES_PER_REQUEST_MAX) {
          setProblem(`Paste at most ${OWNER_SERVICES_PER_REQUEST_MAX} services at a time.`);
          return;
        }
        if (!parsed.names.length) {
          setProblem("Add at least one service, one per line.");
          return;
        }
        const newCount = parsed.names.filter((n) => !existing.has(n.toLowerCase())).length;
        if (newCount > remaining) {
          setProblem(`You can add ${remaining} more service${remaining === 1 ? "" : "s"} — the limit is ${limit}.`);
          return;
        }
        setProblem(null);
        try {
          await onAdd(parsed.names, parsed.duplicates);
          setText("");
          setOpen(false);
        } catch {
          /* the mutation's own error banner shows it */
        }
      }}
    >
      <FormField
        label="Services, one per line"
        htmlFor="gmb-svc-paste"
        hint="Blank lines are ignored; services already in your list are skipped."
        error={problem ?? undefined}
      >
        <Textarea id="gmb-svc-paste" rows={6} value={text} onChange={(e) => setText(e.target.value)} />
      </FormField>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="xs" disabled={pending}>
          {pending ? <Loader2 className="size-3 animate-spin" aria-hidden="true" /> : null}
          Add services
        </Button>
        <Button type="button" size="xs" variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
