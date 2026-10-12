"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { GmbErrorState, GmbInlineSpinner, GmbLoading } from "@/components/gmb/gmb-states";
import { CheckStrip, StatusMark, type OutcomeCounts } from "@/components/gmb/audit-visuals";
import { auditDomainDescription, auditDomainLabel, auditSeverityLabel, evidenceLines, outcomeNextStep, percent } from "@/lib/gmbAudit";
import {
  auditText,
  findingAbout,
  findingNextStep,
  findingSourceText,
  findingTitle,
  outcomeCount,
  outcomeText,
  plainRefs,
  sendloActionText,
} from "@/lib/gmbAuditCopy";
import type { GmbAudit, GmbAuditFinding } from "@/types/gmb";
import type { useGmbAuditFindings } from "@/hooks/gmb/useGmbAudit";

/*
 * GMB-AUDIT-UX-2 "All findings": areas on the left, one area's checks on the right. The list is the audit's full
 * findings list in the backend's order — filtered here by area and grouped by result, never re-sorted. Each row shows
 * the plain title, the result and what we found; the next step, why it matters, the Sendlo action and the technical
 * details (original check, source, confidence, measured values) open on demand.
 */

const AREAS = ["RISK", "PROFILE", "CATEGORIES", "SERVICES", "REPUTATION", "PHOTOS", "POSTS", "LOCAL_RELEVANCE", "PERFORMANCE"];
const ALL = "__ALL__";
const NEEDS_WORK = ["FAIL", "PARTIAL", "UNKNOWN"] as const;

/** The Sendlo action on a finding: a link when the feature exists today, plain text when it's planned. */
export function SendloActionLine({ action, hrefFor }: {
  action: GmbAuditFinding["sendlo_action"];
  hrefFor: (key: string) => string | null;
}) {
  if (!action) return null;
  const href = action.type === "SENDLO_AVAILABLE" ? hrefFor(action.key) : null;
  const label = sendloActionText(action);
  return (
    <p className="text-sm">
      <span className="font-medium">{auditText("sendlo_can_help")}: </span>
      {href ? (
        <Link href={href} className="text-primary underline-offset-4 hover:underline">
          {label}
        </Link>
      ) : (
        <span className="text-muted-foreground">{label}</span>
      )}
    </p>
  );
}

/** Kept for callers of the UX-1 component: the status shape for an outcome (decorative; text is always alongside). */
export function OutcomeIcon({ outcome }: { outcome: string }) {
  return <StatusMark outcome={outcome} className="mt-0.5" />;
}

function Part({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-semibold text-muted-foreground">{label}</p>
      <div className="mt-0.5 break-words">{children}</div>
    </div>
  );
}

/** What we couldn't check, and why — never presented as a failure. */
function unknownReason(f: GmbAuditFinding): string {
  const v = f.evidence?.values as Record<string, unknown> | undefined;
  if (v?.rule_error) return auditText("unknown_error");
  return auditText("unknown_missing");
}

function FindingRow({ finding, result, aiWhy, hrefFor, open, uniformUnknown }: {
  finding: GmbAuditFinding;
  result: GmbAudit["result"];
  aiWhy: string | null;
  hrefFor: (key: string) => string | null;
  open: boolean;
  uniformUnknown: boolean;
}) {
  const unmet = finding.outcome === "FAIL" || finding.outcome === "PARTIAL";
  const next = findingNextStep(finding);
  const about = findingAbout(finding);
  const lines = evidenceLines(finding.evidence?.values);
  const detail = finding.evidence?.detail ? plainRefs(finding.evidence.detail) : null;
  const title = findingTitle(finding);
  return (
    <li id={`gmb-finding-${finding.finding_id}`} className="scroll-mt-24 border-b border-border last:border-0">
      <details className="group" open={open || undefined}>
        <summary className="grid cursor-pointer list-none grid-cols-[18px_minmax(0,1fr)_auto] items-start gap-x-2.5 gap-y-0.5 px-1 py-3 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
          <StatusMark outcome={finding.outcome} className="mt-0.5" />
          <span className="min-w-0">
            <span className="block break-words text-sm font-semibold">{title}</span>
            <span className="sr-only">. {outcomeText(finding.outcome)}{unmet ? `, ${auditSeverityLabel(finding.severity)}` : ""}.</span>
            {detail && <span className="mt-0.5 block break-words text-sm text-muted-foreground">{detail}</span>}
          </span>
          <span className="flex items-center gap-1.5 whitespace-nowrap pt-0.5 text-xs text-muted-foreground" aria-hidden="true">
            {unmet && auditSeverityLabel(finding.severity)}
            <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
          </span>
        </summary>
        <div className="space-y-3 pb-4 pl-[38px] pr-1 text-sm">
          {unmet ? (
            <Part label={next.kind === "tip" ? auditText("tip") : auditText("what_you_can_do")}>
              <p>{next.text}</p>
            </Part>
          ) : finding.outcome === "UNKNOWN" ? (
            !uniformUnknown && (
              <Part label={auditText("what_we_found")}>
                <p>{unknownReason(finding)}</p>
              </Part>
            )
          ) : (
            <Part label={next.kind === "tip" && finding.outcome === "OBSERVED" ? auditText("tip") : auditText("what_you_can_do")}>
              <p>{finding.outcome === "OBSERVED" && next.kind === "tip" ? next.text : outcomeNextStep(finding.outcome) ?? next.text}</p>
            </Part>
          )}
          {aiWhy && unmet ? (
            <Part label={<>{auditText("why_this_matters")} <span className="rounded bg-primary/10 px-1 text-[10px] font-bold text-primary">AI</span></>}>
              <p>{aiWhy}</p>
            </Part>
          ) : about ? (
            <Part label={about.kind === "why" ? auditText("why_this_matters") : auditText("what_we_look_at")}>
              <p>{about.text}</p>
            </Part>
          ) : null}
          {unmet && <SendloActionLine action={finding.sendlo_action} hrefFor={hrefFor} />}
          <div className="space-y-1 border-t border-border pt-2.5 text-xs text-muted-foreground">
            <p className="break-words">
              {finding.source.length > 0 && <>From {finding.source.map(findingSourceText).join(", ")} · </>}
              Check: {finding.title} ({finding.check_id}) · How sure we are: {percent(finding.confidence) ?? "—"}
              {" · "}Area: {auditDomainLabel(finding.impact_area, result)}
            </p>
            {lines.length > 0 && (
              <ul aria-label="Measured values" className="list-disc space-y-0.5 pl-4">
                {lines.map((l) => (
                  <li key={l} className="break-words">
                    {l}
                  </li>
                ))}
              </ul>
            )}
            {finding.evidence === null && <p>{auditText("evidence_expired")}</p>}
          </div>
        </div>
      </details>
    </li>
  );
}

function countsOf(list: GmbAuditFinding[]): OutcomeCounts {
  const out: OutcomeCounts = {};
  for (const f of list) out[f.outcome] = (out[f.outcome] ?? 0) + 1;
  return out;
}

function summaryOf(list: GmbAuditFinding[], area: string): string {
  const c = countsOf(list);
  const fix = (c.FAIL ?? 0) + (c.PARTIAL ?? 0);
  if (!fix && (c.UNKNOWN ?? 0) && !(c.PASS ?? 0) && area !== "RISK") return "No data yet — not a zero";
  if (fix) return ["FAIL", "PARTIAL"].filter((o) => c[o]).map((o) => outcomeCount(o, c[o] ?? 0)).join(" · ");
  return "Every check looks good";
}

/** Every check of a finished audit: an area rail and that area's checks, from the one full findings list. */
export function AuditFindings({ audit, query, hrefFor, area, onAreaChange, openId }: {
  audit: GmbAudit;
  query: ReturnType<typeof useGmbAuditFindings>;
  hrefFor: (key: string) => string | null;
  /** The area to show; null = everything that needs attention, across all areas. */
  area: string | null;
  onAreaChange: (area: string | null) => void;
  /** A finding to show expanded (opened from "Fix these first"). */
  openId: string | null;
}) {
  const [showAll, setShowAll] = useState(false);
  useEffect(() => setShowAll(false), [area]);
  const findings = query.data?.findings ?? [];
  const result = audit.result;
  const isAi = audit.analysis_source === "AI";
  const aiWhy = new Map<string, string>();
  for (const p of audit.analysis?.top_priorities ?? []) {
    if (isAi && !p.deterministic && p.why_it_matters) for (const id of p.finding_ids) if (!aiWhy.has(id)) aiWhy.set(id, p.why_it_matters);
  }
  const areas = AREAS.filter((a) => findings.some((f) => f.impact_area === a)).concat(
    [...new Set(findings.map((f) => f.impact_area))].filter((a) => !AREAS.includes(a)),
  );
  const current = area === null ? ALL : area;
  const list = current === ALL ? findings : findings.filter((f) => f.impact_area === current);
  const by = (o: string) => list.filter((f) => f.outcome === o);
  const attention = NEEDS_WORK.reduce((n, o) => n + by(o).length, 0);
  const rest = [...by("PASS"), ...by("NA"), ...by("OBSERVED")];
  const uniformUnknown = current !== ALL && current !== "RISK" && list.length > 0 && list.every((f) => f.outcome === "UNKNOWN");
  const domain = current === ALL ? null : result?.domain_scores?.[current];
  const score = domain && "score" in domain && domain.status === "SCORED" ? domain.score : null;
  const allIssues = findings.filter((f) => (NEEDS_WORK as readonly string[]).includes(f.outcome)).length;

  const row = (f: GmbAuditFinding) => (
    <FindingRow key={f.finding_id} finding={f} result={result} aiWhy={aiWhy.get(f.finding_id) ?? null} hrefFor={hrefFor}
      open={openId === f.finding_id} uniformUnknown={uniformUnknown} />
  );
  const bucket = (o: string, title: string) => {
    const items = by(o);
    if (!items.length) return null;
    return (
      <div className="mt-5" key={o}>
        <h4 className="flex items-center gap-2 text-sm font-bold">
          <StatusMark outcome={o} size={14} /> {title} <span className="font-normal text-muted-foreground">{items.length}</span>
        </h4>
        <ul className="mt-1">{items.map(row)}</ul>
      </div>
    );
  };

  return (
    <section id="gmb-audit-findings-section" aria-labelledby="gmb-audit-findings" className="scroll-mt-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 id="gmb-audit-findings" className="text-lg font-bold tracking-tight">
          All findings
        </h3>
        {query.isFetching && query.data && <GmbInlineSpinner label="Updating" />}
      </div>
      {!audit.evidence_available && (
        <p className="mb-3 text-sm text-muted-foreground">
          Measured values from Google are kept for a limited time and are no longer shown for this audit. Results and
          next steps are unchanged.
        </p>
      )}
      {query.isPending ? (
        <GmbLoading rows={3} label="Loading findings" />
      ) : query.isError && !query.data ? (
        <GmbErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : findings.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border py-6 text-center text-sm text-muted-foreground">No findings for this audit.</p>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
          <nav aria-label="Areas" className="rounded-2xl border border-border bg-card p-2 lg:sticky lg:top-4">
            <ul className="grid gap-0.5 sm:grid-cols-2 lg:grid-cols-1">
              {[ALL, ...areas].map((a) => {
                const own = a === ALL ? findings : findings.filter((f) => f.impact_area === a);
                const d = a === ALL ? null : result?.domain_scores?.[a];
                const s = d && "score" in d && d.status === "SCORED" ? d.score : null;
                return (
                  <li key={a}>
                    <button type="button" aria-current={current === a ? "true" : undefined}
                      onClick={() => onAreaChange(a === ALL ? null : a)}
                      className={cn("grid min-h-11 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                        current === a && "bg-primary/10")}>
                      <span className="text-sm font-semibold">{a === ALL ? "Everything to improve" : auditDomainLabel(a, result)}</span>
                      <span className="text-sm font-bold tabular-nums">{a === ALL ? allIssues : s ?? "—"}</span>
                      <span className="col-span-2 text-xs text-muted-foreground">
                        {a === ALL ? `Across all ${areas.length} areas` : summaryOf(own, a)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-5" aria-live="polite">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h4 className="text-lg font-bold tracking-tight">
                  {current === ALL ? "Everything to improve" : auditDomainLabel(current, result)}
                  {score !== null && <span className="ml-1.5 text-base font-medium text-muted-foreground">· {score} / 100</span>}
                </h4>
                <p className="mt-1 text-sm text-muted-foreground">
                  {current === ALL ? "Every check that needs fixing, is partly met or couldn't be checked, in your audit's order." : auditDomainDescription(current)}
                </p>
                {current !== ALL && <CheckStrip counts={countsOf(list)} size={13} className="mt-2.5" />}
              </div>
              {rest.length > 0 && (
                <div role="group" aria-label="Show" className="inline-flex rounded-xl bg-muted p-1">
                  <button type="button" aria-pressed={!showAll} onClick={() => setShowAll(false)}
                    className={cn("min-h-9 rounded-lg px-3 text-xs font-semibold", !showAll ? "bg-card shadow-sm" : "text-muted-foreground")}>
                    To improve
                  </button>
                  <button type="button" aria-pressed={showAll} onClick={() => setShowAll(true)}
                    className={cn("min-h-9 rounded-lg px-3 text-xs font-semibold", showAll ? "bg-card shadow-sm" : "text-muted-foreground")}>
                    All {list.length} checks
                  </button>
                </div>
              )}
            </div>
            {uniformUnknown && (
              <p className="mt-3 flex items-start gap-2 rounded-xl bg-muted/60 px-3 py-2.5 text-sm">
                <StatusMark outcome="UNKNOWN" size={15} className="mt-0.5" />
                {auditText("unknown_missing")} {auditText("no_area_score")}
              </p>
            )}
            {current === "RISK" && <p className="mt-3 rounded-xl bg-muted/60 px-3 py-2.5 text-sm">{auditText("risk_not_scored")}</p>}
            {bucket("FAIL", outcomeText("FAIL"))}
            {bucket("PARTIAL", outcomeText("PARTIAL"))}
            {bucket("UNKNOWN", "We couldn't check these")}
            {attention === 0 && (
              <p className="mt-5 flex items-center gap-2 text-sm">
                <StatusMark outcome="PASS" /> {auditText("nothing_to_fix")}
              </p>
            )}
            {showAll ? (
              <>
                {bucket("PASS", outcomeText("PASS"))}
                {bucket("OBSERVED", outcomeText("OBSERVED"))}
                {bucket("NA", outcomeText("NA"))}
              </>
            ) : rest.length > 0 ? (
              <p className="mt-4">
                <button type="button" onClick={() => setShowAll(true)}
                  className="min-h-9 text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                  Show the other {rest.length} checks ({by("PASS").length} look good)
                </button>
              </p>
            ) : null}
          </div>
        </div>
      )}
    </section>
  );
}
