"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { AuditOutcomeBadge, AuditSeverityBadge } from "@/components/gmb/audit-badges";
import { GmbErrorState, GmbInlineSpinner, GmbLoading } from "@/components/gmb/gmb-states";
import { useGmbAuditFindings } from "@/hooks/gmb/useGmbAudit";
import { AUDIT_DOMAIN_ORDER, auditDomainLabel, evidenceLines, percent } from "@/lib/gmbAudit";
import type { GmbAudit, GmbAuditFinding } from "@/types/gmb";

const OUTCOME_FILTERS: Array<{ value: string; label: string }> = [
  { value: "", label: "All" },
  { value: "FAIL", label: "Failed" },
  { value: "PARTIAL", label: "Partial" },
  { value: "PASS", label: "Passed" },
  { value: "UNKNOWN", label: "Not evaluated" },
];

const SELECT_CLASS =
  "h-9 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

/** The Sendlo action line on a finding: a link when the feature exists today, plain text when it's planned. */
export function SendloActionLine({
  action,
  hrefFor,
}: {
  action: GmbAuditFinding["sendlo_action"];
  hrefFor: (key: string) => string | null;
}) {
  if (!action) return null;
  const href = action.type === "SENDLO_AVAILABLE" ? hrefFor(action.key) : null;
  return (
    <p className="text-xs">
      <span className="font-medium">Sendlo: </span>
      {href ? (
        <Link href={href} className="text-primary underline-offset-4 hover:underline">
          {action.label}
        </Link>
      ) : (
        <span className="text-muted-foreground">{action.label}</span>
      )}
    </p>
  );
}

function FindingItem({
  finding,
  result,
  hrefFor,
}: {
  finding: GmbAuditFinding;
  result: GmbAudit["result"];
  hrefFor: (key: string) => string | null;
}) {
  const lines = evidenceLines(finding.evidence?.values);
  return (
    <li>
      <details className="group rounded-xl border border-border bg-card">
        <summary className="flex cursor-pointer list-none items-start gap-3 p-3 [&::-webkit-details-marker]:hidden">
          <div className="min-w-0 flex-1 space-y-1.5">
            <p className="break-words text-sm font-medium">{finding.title}</p>
            <span className="flex flex-wrap items-center gap-1.5">
              <AuditOutcomeBadge outcome={finding.outcome} />
              <AuditSeverityBadge severity={finding.severity} />
              <span className="text-[11px] text-muted-foreground">{auditDomainLabel(finding.impact_area, result)}</span>
            </span>
          </div>
          <ChevronDown className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div className="space-y-2 border-t border-border px-3 pb-3 pt-2.5 text-sm">
          <p className="text-muted-foreground">{finding.current_state}</p>
          {finding.evidence?.detail && (
            <p>
              <span className="font-medium">Evidence: </span>
              {finding.evidence.detail}
            </p>
          )}
          {lines.length > 0 && (
            <ul className="list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
              {lines.map((l) => (
                <li key={l} className="break-words">
                  {l}
                </li>
              ))}
            </ul>
          )}
          <p>
            <span className="font-medium">Recommendation: </span>
            {finding.recommendation}
          </p>
          <p className="text-xs text-muted-foreground">
            Confidence {percent(finding.confidence) ?? "—"}
            {finding.source.length > 0 && <> · Source: {finding.source.join(", ")}</>}
          </p>
          <SendloActionLine action={finding.sendlo_action} hrefFor={hrefFor} />
        </div>
      </details>
    </li>
  );
}

/** Every check of a finished audit, filtered server-side (`?outcome=` / `?domain=`). */
export function AuditFindings({ audit, hrefFor }: { audit: GmbAudit; hrefFor: (key: string) => string | null }) {
  const [outcome, setOutcome] = useState("");
  const [domain, setDomain] = useState("");
  const query = useGmbAuditFindings(audit.id, { outcome, domain });
  const findings = query.data?.findings ?? [];

  return (
    <section aria-labelledby="gmb-audit-findings" className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="gmb-audit-findings" className="text-[13px] font-semibold">
          All findings
        </h3>
        {query.isFetching && query.data && <GmbInlineSpinner label="Updating" />}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Filter by result" className="flex flex-wrap gap-1">
          {OUTCOME_FILTERS.map((f) => (
            <button
              key={f.value || "all"}
              type="button"
              aria-pressed={outcome === f.value}
              onClick={() => setOutcome(f.value)}
              className={cn(
                "h-8 rounded-lg border px-2.5 text-xs font-medium transition-colors",
                outcome === f.value
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-input bg-transparent text-foreground hover:bg-muted",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
        <label className="sr-only" htmlFor="gmb-audit-domain-filter">
          Filter by area
        </label>
        <select
          id="gmb-audit-domain-filter"
          className={SELECT_CLASS}
          value={domain}
          onChange={(e) => setDomain(e.target.value)}
        >
          <option value="">All areas</option>
          {[...AUDIT_DOMAIN_ORDER, "RISK"].map((d) => (
            <option key={d} value={d}>
              {auditDomainLabel(d, audit.result)}
            </option>
          ))}
        </select>
      </div>

      {!audit.evidence_available && (
        <p className="text-xs text-muted-foreground">
          Measured values from Google are kept for a limited time and are no longer shown for this audit. Results and
          recommendations are unchanged.
        </p>
      )}

      {query.isPending ? (
        <GmbLoading rows={3} label="Loading findings" />
      ) : query.isError && !query.data ? (
        <GmbErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <>
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {findings.length === 1 ? "1 finding" : `${findings.length} findings`}
          </p>
          {findings.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border py-6 text-center text-xs text-muted-foreground">
              No findings match these filters.
            </p>
          ) : (
            <ul className="space-y-2">
              {findings.map((f) => (
                <FindingItem key={f.finding_id} finding={f} result={audit.result} hrefFor={hrefFor} />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
