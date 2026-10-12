"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, Info, ListChecks, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { AuditFindings } from "@/components/gmb/audit-findings";
import { PerformanceSection, SearchTermsSection, VerificationActionsSection } from "@/components/gmb/audit-sections";
import { CheckStrip, HealthDial, ResultBar, StatusLegend, StatusMark, type OutcomeCounts } from "@/components/gmb/audit-visuals";
import { formatDateTime } from "@/components/gmb/format";
import { useGmbParams } from "@/components/gmb/use-gmb-params";
import { useGmbAuditFindings } from "@/hooks/gmb/useGmbAudit";
import {
  AUDIT_SOURCE_ORDER,
  auditAge,
  auditBandLabel,
  auditBandMeaning,
  auditDomainLabel,
  auditScoreExplainer,
  auditSourceLabel,
  auditSourceReason,
  auditSourceStateLabel,
  confidenceLabel,
  isRiskScore,
  percent,
  priorityFindings,
  unavailableSources,
} from "@/lib/gmbAudit";
import { auditText, checkCopy, findingNextStep, findingTitle, outcomeCount, plainRefs } from "@/lib/gmbAuditCopy";
import type { GmbAudit, GmbAuditAnalysis, GmbAuditFinding, GmbAuditScore } from "@/types/gmb";

/*
 * GMB-AUDIT-UX-2 / UX-2.1: the results of a finished audit, in the approved order —
 *   1. how the profile is doing (dial with the risk cap, band, result breakdown)
 *   2. the three things to fix first            3. what is already working well
 *   4. every area at a glance (one mark per check — select an area to open its checks)
 *   5. the next practical step (and the 30-day plan)
 *   then: all findings, more detail (customer actions, search terms, verification, written analysis, what we checked)
 *   and the disclaimer.
 * Presentation only: every number, status, order and compliance rule comes from the API as before; wording is the
 * approved display copy (gmbAuditCopy). AI-written text keeps its "AI" label.
 */

/** Score caps of the backend's risk gate (scoring.py) — shown, never computed here. */
const GATE_CAP: Record<string, number> = { HIGH: 70, CRITICAL: 40 };
const AREA_ORDER = ["RISK", "PROFILE", "CATEGORIES", "SERVICES", "REPUTATION", "PHOTOS", "POSTS", "LOCAL_RELEVANCE", "PERFORMANCE"];

function AiBadge() {
  return (
    <span title="Written by AI from this audit's findings"
      className="ml-1 inline-flex items-center rounded bg-primary/10 px-1 align-middle text-[10px] font-bold tracking-wide text-primary">
      AI<span className="sr-only"> (written by AI)</span>
    </span>
  );
}

function FromChecksLabel() {
  return (
    <span className="inline-flex items-center rounded-full bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
      {auditText("from_checks")}
    </span>
  );
}

function SectionHead({ id, title, aside }: { id: string; title: string; aside?: React.ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <h3 id={id} className="text-lg font-bold tracking-tight">
        {title}
      </h3>
      {aside}
    </div>
  );
}

/** A failed critical/high risk check while the score is capped — the backend's risk gate (scoring.py). */
function capsScore(f: GmbAuditFinding | undefined, result: GmbAuditScore | null): boolean {
  return (
    !!f &&
    f.impact_area === "RISK" &&
    f.outcome === "FAIL" &&
    (f.severity === "CRITICAL" || f.severity === "HIGH") &&
    !!result &&
    GATE_CAP[result.risk_gate] !== undefined
  );
}

function countsOf(findings: GmbAuditFinding[]): OutcomeCounts {
  const out: OutcomeCounts = {};
  for (const f of findings) out[f.outcome] = (out[f.outcome] ?? 0) + 1;
  return out;
}

/* ---------------------------------------------------------------------------------------- identity */

function Identity({ audit }: { audit: GmbAudit }) {
  const b = audit.business;
  const age = auditAge(audit.completed_at);
  const when = formatDateTime(audit.completed_at);
  return (
    <div className="min-w-0">
      {b?.name ? (
        <p className="break-words text-xl font-bold tracking-tight">{b.name}</p>
      ) : (
        <p className="text-xl font-bold tracking-tight">Your profile health</p>
      )}
      <p className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-sm text-muted-foreground">
        {b && [b.primary_category, b.locality].some(Boolean) && (
          <span className="break-words">{[b.primary_category, b.locality].filter(Boolean).join(" · ")}</span>
        )}
        {b?.early_stage_profile && <span>New profile</span>}
        <span>
          Checked {age ? `${age}, ` : ""}
          {when ?? "—"}
        </span>
        {audit.status === "PARTIAL" && <span className="font-semibold text-amber-800 dark:text-warning">Some Google data unavailable</span>}
      </p>
    </div>
  );
}

function PartialNotice({ result }: { result: GmbAuditScore }) {
  const missing = unavailableSources(result);
  return (
    <div role="status" className="rounded-2xl border border-warning/40 bg-warning/10 p-4">
      <p className="flex items-center gap-1.5 text-sm font-semibold">
        <TriangleAlert className="size-4 text-amber-700 dark:text-warning" aria-hidden="true" />
        {auditText("partial_title")}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">{auditText("partial_body")}</p>
      {missing.length > 0 && (
        <ul className="mt-2 space-y-0.5 text-sm">
          {missing.map((key) => (
            <li key={key} className="break-words">
              <span className="font-medium">{auditSourceLabel(key)}</span>
              <span className="text-muted-foreground">
                {" "}
                — {auditSourceStateLabel(result.source_status[key]?.state ?? "")}
                {auditSourceReason(result.source_status[key]?.reason) ? `. ${auditSourceReason(result.source_status[key]?.reason)}` : ""}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------------------------------ health */

function Health({ audit, result, findings, riskIsFirst }: { audit: GmbAudit; result: GmbAuditScore; findings: GmbAuditFinding[]; riskIsFirst: boolean }) {
  const score = result.overall_score;
  const cap = GATE_CAP[result.risk_gate] ?? null;
  const counts: OutcomeCounts = result.finding_counts ?? {};
  const capping = findings.filter((f) => capsScore(f, result));
  const conf = confidenceLabel(result.confidence);
  const partlyRead = AUDIT_SOURCE_ORDER.filter((k) => result.source_status?.[k]?.state === "TRUNCATED");
  const n = findings.length || Object.values(counts).reduce<number>((sum, v) => sum + (v ?? 0), 0);
  const na = counts.NA ?? 0;
  const info = counts.OBSERVED ?? 0;
  const bandLabel = score === null ? auditBandLabel("INSUFFICIENT_DATA") : auditBandLabel(result.overall_band);
  return (
    <section aria-labelledby="gmb-audit-overall" className="grid gap-6 rounded-2xl border border-border bg-card p-5 sm:p-6 md:grid-cols-[200px_minmax(0,1fr)] md:items-center">
      <h3 id="gmb-audit-overall" className="sr-only">
        {auditText("health_heading")}
      </h3>
      <div className="flex justify-center md:justify-start">
        <HealthDial score={score} band={result.overall_band} cap={cap}
          label={score === null ? "Profile health: not enough data to score" : `Profile health ${score} out of 100, ${bandLabel}${cap !== null ? `. Capped at ${cap}` : ""}`} />
      </div>
      <div className="min-w-0 space-y-3">
        <div>
          <p className="text-2xl font-bold tracking-tight">{bandLabel}</p>
          <p className="mt-1 text-[15px]">{auditBandMeaning(result.overall_band, score)}</p>
        </div>
        <ResultBar counts={counts} />
        {(na > 0 || info > 0) && (
          <p className="text-xs text-muted-foreground">
            Plus {na} that {na === 1 ? "doesn't apply" : "don't apply"} to you and {info} shown for your information.
          </p>
        )}
        {cap !== null && (
          <p className="flex items-start gap-2.5 rounded-xl border-l-[3px] border-warning bg-warning/10 px-3 py-2.5 text-sm">
            <StatusMark outcome="PARTIAL" size={16} className="mt-0.5" />
            <span>
              <span className="font-semibold">{auditText("cap_title")}.</span> {auditText("cap_body", { cap }).replace(/\.$/, "")}
              {capping.length > 0 ? <>: “{findingTitle(capping[0])}”{capping.length > 1 ? ` and ${capping.length - 1} more` : ""}.</> : "."}{" "}
              {riskIsFirst && "It's step 1 below. "}The mark on the dial shows the cap.
            </span>
          </p>
        )}
        <details className="group text-sm">
          <summary className="inline-flex cursor-pointer list-none items-center gap-1 font-semibold text-primary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
            How the score works
            <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="mt-2 max-w-prose space-y-2 text-muted-foreground">
            <p>{auditScoreExplainer(n)}</p>
            <dl className="grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-3" aria-describedby="gmb-audit-coverage-note">
              <div>
                <dt>{auditText("coverage_label")}</dt>
                <dd className="font-medium text-foreground tabular-nums">{result.coverage_pct === null ? "—" : `${result.coverage_pct}%`}</dd>
              </div>
              <div>
                <dt>{auditText("confidence_label")}</dt>
                <dd className="font-medium text-foreground">
                  {conf ?? "—"}
                  {result.confidence !== null && <span className="font-normal text-muted-foreground"> ({percent(result.confidence)})</span>}
                </dd>
              </div>
              <div>
                <dt>Completed</dt>
                <dd className="font-medium text-foreground">{formatDateTime(audit.completed_at) ?? "—"}</dd>
              </div>
            </dl>
            <p id="gmb-audit-coverage-note" className="text-xs">
              {auditText("coverage_note")}
              {partlyRead.length > 0 && (
                <> Partly read: {partlyRead.map((k) => auditSourceLabel(k)).join(", ")} — see What we checked.</>
              )}
            </p>
          </div>
        </details>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------------------- top three */

interface TopItem {
  key: string;
  finding: GmbAuditFinding | undefined;
  cited: GmbAuditFinding[];
  title: string;
  next: string;
  found: string | null;
  ai: boolean;
  fromChecks: boolean;
  help: boolean;
  /** Some part must be done by the owner outside Sendlo (GMB-AUDIT-3 priority field; undefined on older audits). */
  ownerAction: boolean | undefined;
  confidence: number | null;
}

/**
 * Up to three "fix these first" items in the narrative's own order (a capping risk is always first there), else the
 * first issues. AI text stays as the AI wrote it (marked AI); text that came from the checks — a template narrative or
 * a priority the backend inserted — uses the approved copy when it cites exactly one known check.
 */
function topItems(audit: GmbAudit, findings: GmbAuditFinding[]): TopItem[] {
  const byId = new Map(findings.map((f) => [f.finding_id, f]));
  const isAi = audit.analysis_source === "AI";
  const pr = [...(audit.analysis?.top_priorities ?? [])].sort((a, b) => a.priority - b.priority).slice(0, 3);
  if (pr.length > 0) {
    return pr.map((p, i) => {
      const cited = p.finding_ids.map((id) => byId.get(id)).filter((f): f is GmbAuditFinding => !!f);
      const f = cited[0];
      const fromChecks = !isAi || p.deterministic === true;
      const plain = fromChecks && cited.length === 1 && !!checkCopy(f?.check_id);
      const ev = (Array.isArray(p.evidence) ? p.evidence.filter((e) => typeof e === "string" && e) : [])[0] ?? f?.evidence?.detail ?? null;
      return {
        key: `p-${i}`,
        finding: f,
        cited,
        title: plain && f ? findingTitle(f) : p.title,
        next: plain && f ? findingNextStep(f).text : p.recommended_action,
        found: ev ? plainRefs(ev) : null,
        ai: isAi && p.deterministic !== true,
        fromChecks: isAi && p.deterministic === true,
        help: typeof p.sendlo_can_assist === "boolean" ? p.sendlo_can_assist : false,
        ownerAction: typeof p.owner_action_required === "boolean" ? p.owner_action_required : undefined,
        confidence: typeof p.confidence === "number" ? p.confidence : f?.confidence ?? null,
      };
    });
  }
  return priorityFindings(findings)
    .slice(0, 3)
    .map((f) => ({
      key: f.finding_id,
      finding: f,
      cited: [f],
      title: findingTitle(f),
      next: findingNextStep(f).text,
      found: f.evidence?.detail ? plainRefs(f.evidence.detail) : null,
      ai: false,
      fromChecks: false,
      help: false,
      ownerAction: undefined,
      confidence: f.confidence,
    }));
}

function FixTheseFirst({ audit, findings, issueCount, onOpenFinding, onSeeAll }: {
  audit: GmbAudit;
  findings: GmbAuditFinding[];
  issueCount: number;
  onOpenFinding: (f: GmbAuditFinding) => void;
  onSeeAll: () => void;
}) {
  const items = topItems(audit, findings);
  const anyAi = items.some((x) => x.ai);
  const ownerCount = items.filter((x) => x.ownerAction === true).length;
  const helpCount = items.filter((x) => x.help).length;
  const hasSplit = items.some((x) => x.ownerAction !== undefined);
  return (
    <section aria-labelledby="gmb-audit-priorities">
      <SectionHead id="gmb-audit-priorities" title={auditText("fix_first")}
        aside={issueCount > 0 ? (
          <button type="button" onClick={onSeeAll} className="text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
            See all {issueCount} things to improve →
          </button>
        ) : undefined} />
      {items.length === 0 ? (
        <p className="flex items-center gap-2 rounded-2xl border border-border bg-card p-4 text-sm">
          <StatusMark outcome="PASS" /> {auditText("nothing_to_fix")}
        </p>
      ) : (
        <>
          <p className="mb-3 text-sm text-muted-foreground">
            {auditText("fix_first_note")}
            {hasSplit && <> {ownerCount} {ownerCount === 1 ? "needs" : "need"} action from you outside Sendlo · {helpCount} Sendlo can help with.</>}
          </p>
          <ol className="grid gap-3 md:grid-cols-3">
            {items.map((it, i) => {
              const capping = capsScore(it.finding, audit.result);
              return (
                <li key={it.key} className={cn("flex min-w-0 flex-col gap-2 rounded-2xl border p-4",
                  capping ? "border-warning/50 bg-warning/10" : "border-border bg-card")}>
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-muted-foreground">
                    <span className={cn("grid size-7 shrink-0 place-items-center rounded-full text-sm font-bold text-white",
                      capping ? "bg-amber-600 dark:bg-warning dark:text-background" : "bg-foreground text-background")} aria-hidden="true">
                      {i + 1}
                    </span>
                    {it.finding && <span className="break-words">{auditDomainLabel(it.finding.impact_area, audit.result)}</span>}
                  </div>
                  <p className="break-words text-base font-bold leading-snug tracking-tight">
                    <span className="sr-only">{i + 1}. </span>
                    {it.title}
                    {it.ai && <AiBadge />}
                  </p>
                  {it.found && <p className="break-words text-sm text-muted-foreground">{it.found}</p>}
                  {it.confidence !== null && <p className="text-xs text-muted-foreground">How sure we are: {percent(it.confidence)}</p>}
                  <p className="break-words text-sm">
                    <span className="font-semibold">Next step: </span>
                    {it.next}
                  </p>
                  <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-1">
                    {capping && (
                      <span className="rounded-full border border-amber-700/60 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-warning dark:text-warning">
                        {auditText("cap_title")}
                      </span>
                    )}
                    {it.ownerAction && (
                      <span className="rounded-full border border-border px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                        You do this yourself (outside Sendlo)
                      </span>
                    )}
                    {it.help && (
                      <span className="rounded-full border border-primary/50 px-2 py-0.5 text-[11px] font-semibold text-primary">
                        {auditText("sendlo_can_help")}
                      </span>
                    )}
                    {it.fromChecks && <FromChecksLabel />}
                    {it.finding && (
                      <button type="button" onClick={() => onOpenFinding(it.finding!)}
                        className="ml-auto min-h-8 text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                        Details<span className="sr-only"> for {it.title}</span>
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
          {anyAi && (
            <p className="mt-2 text-xs text-muted-foreground">
              <AiBadge /> {auditText("ai_written")}
            </p>
          )}
        </>
      )}
    </section>
  );
}

/* ----------------------------------------------------------------------------------- working well */

function WorkingWell({ audit, result }: { audit: GmbAudit; result: GmbAuditScore }) {
  const passed = result.finding_counts?.PASS ?? 0;
  const isAi = audit.analysis_source === "AI";
  const strengths = audit.analysis?.strengths ?? [];
  const fullyMet = AREA_ORDER.filter((k) => {
    const d = result.domain_scores?.[k];
    return d && !isRiskScore(d) && d.status === "SCORED" && d.score !== null && !(d.counts.FAIL ?? 0) && !(d.counts.PARTIAL ?? 0) && (d.counts.PASS ?? 0) > 0;
  });
  if (passed === 0 && strengths.length === 0) return null;
  return (
    <section aria-labelledby="gmb-audit-working-well">
      <SectionHead id="gmb-audit-working-well" title={auditText("working_well")} />
      <div className="grid overflow-hidden rounded-2xl border border-border bg-card md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="flex flex-col items-start justify-center gap-1.5 bg-success/10 p-5">
          <StatusMark outcome="PASS" size={22} />
          <p className="text-3xl font-bold leading-none tracking-tight tabular-nums">{passed}</p>
          <p className="text-sm">
            {passed === 1 ? "check looks good" : "checks look good"}
            {fullyMet.length > 0 && <> — including every check in {fullyMet.map((k) => auditDomainLabel(k, result)).join(" and ")}</>}.
          </p>
        </div>
        {strengths.length > 0 && (
          <div className="p-5">
            <ul className="space-y-2.5">
              {strengths.map((s, i) => (
                <li key={i} className="flex gap-2.5 text-sm">
                  <StatusMark outcome="PASS" className="mt-0.5" />
                  <span className="min-w-0 break-words">
                    {plainRefs(s.text)}
                    {isAi && <AiBadge />}
                  </span>
                </li>
              ))}
            </ul>
            {!isAi && <p className="mt-3 text-xs text-muted-foreground">{auditText("template_written")}</p>}
          </div>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------------------------- areas */

function AreaByArea({ result, findings, onOpen, compact = false }: {
  result: GmbAuditScore;
  findings: GmbAuditFinding[];
  onOpen: (area: string) => void;
  compact?: boolean;
}) {
  const rows = AREA_ORDER.map((key) => {
    const own = findings.filter((f) => f.impact_area === key);
    const d = result.domain_scores?.[key];
    const counts: OutcomeCounts = own.length ? countsOf(own) : d && !isRiskScore(d) ? d.counts : {};
    return { key, counts, d, total: Object.values(counts).reduce<number>((sum, v) => sum + (v ?? 0), 0) };
  }).filter((r) => r.total > 0);
  if (!rows.length) return null;
  return (
    <section aria-labelledby="gmb-audit-domains">
      <SectionHead id="gmb-audit-domains" title={auditText("area_by_area")}
        aside={<span className="text-xs text-muted-foreground">{auditText("each_mark")} · select an area to see its checks</span>} />
      <div className="rounded-2xl border border-border bg-card px-2 py-1.5">
        <ul>
          {rows.map(({ key, counts, d }) => {
            const scored = !!d && !isRiskScore(d) && d.status === "SCORED" && d.score !== null;
            const fix = (counts.FAIL ?? 0) + (counts.PARTIAL ?? 0);
            const onlyUnknown = !scored && key !== "RISK" && !(counts.PASS ?? 0) && !fix;
            const summary = onlyUnknown ? "No data yet — not a zero"
              : fix ? ["FAIL", "PARTIAL"].filter((o) => counts[o]).map((o) => outcomeCount(o, counts[o] ?? 0)).join(" · ")
                : "Every check looks good";
            const name = auditDomainLabel(key, result);
            const scoreText = scored ? `${(d as { score: number }).score} out of 100` : key === "RISK" ? "not scored" : "no score yet";
            return (
              <li key={key} className="border-b border-border last:border-0">
                <button type="button" onClick={() => onOpen(key)} aria-label={`${name}: ${scoreText}. ${summary}. Show its checks`}
                  className={cn("grid w-full items-center gap-x-3.5 gap-y-1.5 rounded-xl px-2.5 py-2.5 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                    compact ? "grid-cols-[minmax(0,1fr)_auto]" : "grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[160px_56px_minmax(0,1fr)_170px]")}>
                  <span className="text-sm font-semibold">{name}</span>
                  <span className="text-right text-base font-bold tabular-nums">
                    {scored ? (d as { score: number }).score : <span className="text-xs font-normal text-muted-foreground">{key === "RISK" ? "not scored" : "no data"}</span>}
                  </span>
                  <CheckStrip counts={counts} className={compact ? "col-span-2" : "col-span-2 md:col-span-1"} />
                  {!compact && <span className="col-span-2 text-xs text-muted-foreground md:col-span-1 md:text-right">{summary}</span>}
                </button>
                {key === "PERFORMANCE" && scored && (
                  <p className="px-2.5 pb-2.5 text-xs text-muted-foreground">
                    Scores whether customers call, click through to your website and ask for directions. Ups and downs are
                    shown under Customer actions on Google and aren&apos;t scored.
                  </p>
                )}
              </li>
            );
          })}
        </ul>
        <StatusLegend className="border-t border-border px-2.5 pb-1.5 pt-2.5" />
      </div>
    </section>
  );
}

/* --------------------------------------------------------------------------------- next step */

function planText(audit: GmbAudit, step: GmbAuditAnalysis["thirty_day_plan"][number], byId: Map<string, GmbAuditFinding>) {
  const isAi = audit.analysis_source === "AI";
  const cited = step.finding_ids.map((id) => byId.get(id)).filter((f): f is GmbAuditFinding => !!f);
  if ((!isAi || step.deterministic === true) && cited.length === 1 && checkCopy(cited[0].check_id)) {
    return { text: findingNextStep(cited[0]).text, ai: false };
  }
  return { text: step.action, ai: isAi && step.deterministic !== true };
}

function NextStep({ audit, findings }: { audit: GmbAudit; findings: GmbAuditFinding[] }) {
  const { go } = useGmbParams();
  const plan = [...(audit.analysis?.thirty_day_plan ?? [])].sort((a, b) => a.week - b.week);
  const byId = new Map(findings.map((f) => [f.finding_id, f]));
  const first = plan[0] ? planText(audit, plan[0], byId) : null;
  return (
    <section aria-labelledby="gmb-audit-next-steps" className="grid gap-4 rounded-2xl bg-[#0B2540] p-5 text-white sm:p-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-center dark:bg-[#0E2A47]">
      <div className="min-w-0">
        <h3 id="gmb-audit-next-steps" className="text-xs font-bold uppercase tracking-wider text-sky-200">
          {auditText("next_step")}
        </h3>
        <p className="mt-1 break-words text-lg font-bold">
          {first ? first.text : "Track the fixes from this audit in Action Center."}
          {first?.ai && <AiBadge />}
        </p>
      </div>
      <Button size="lg" className="min-h-11 w-full md:w-auto" onClick={() => go({ section: "actions", location: audit.location_id })}>
        <ListChecks className="size-4" aria-hidden="true" />
        Track in Action Center
      </Button>
      {plan.length > 0 && (
        <details className="group border-t border-white/20 pt-3 md:col-span-2">
          <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-sm font-semibold text-sky-100 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-sky-200/60 [&::-webkit-details-marker]:hidden">
            See the full 30-day plan
            <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <ol className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {plan.map((w, i) => {
              const t = planText(audit, w, byId);
              return (
                <li key={i} className="min-w-0 text-sm">
                  <span className="block text-xs font-bold uppercase tracking-wide text-sky-200">Week {w.week}</span>
                  <span className="break-words">
                    {t.text}
                    {t.ai && <AiBadge />}
                  </span>
                  {audit.analysis_source === "AI" && w.deterministic && <> <FromChecksLabel /></>}
                </li>
              );
            })}
          </ol>
          <p className="mt-3 text-xs text-sky-100/80">
            {audit.analysis_source === "AI" ? auditText("ai_written") : auditText("template_written")}
          </p>
        </details>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------------------ more detail */

function Disclosure({ id, title, subtitle, children }: { id: string; title: React.ReactNode; subtitle?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id}>
    <details className="group rounded-2xl border border-border bg-card">
      <summary className="flex cursor-pointer list-none items-start justify-between gap-3 p-4 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <h3 id={id} className="text-sm font-semibold">
            {title}
          </h3>
          {subtitle && <span className="mt-0.5 block text-xs text-muted-foreground">{subtitle}</span>}
        </span>
        <ChevronDown className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="border-t border-border px-4 pb-4 pt-3">{children}</div>
    </details>
    </section>
  );
}

function StatementList({ title, items }: { title: string; items: Array<{ text: string }> }) {
  if (!items.length) return null;
  return (
    <div>
      <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h4>
      <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm">
        {items.map((s, i) => (
          <li key={i} className="break-words">
            {plainRefs(s.text)}
          </li>
        ))}
      </ul>
    </div>
  );
}

function AnalysisSection({ audit, hrefFor }: { audit: GmbAudit; hrefFor: (key: string) => string | null }) {
  const a = audit.analysis;
  const isAi = audit.analysis_source === "AI";
  if (!a) {
    return (
      <Disclosure id="gmb-audit-analysis" title="Written analysis" subtitle="No longer available for this audit">
        <p className="text-sm text-muted-foreground">
          The written analysis is kept for a limited time and is no longer available for this audit. The scores and
          findings are unchanged — run a new audit for a fresh analysis.
        </p>
      </Disclosure>
    );
  }
  // GMB-AUDIT-3.2: parts of an AI answer the backend replaced with its evidence-based text.
  const fixed = new Set(isAi ? (a.deterministic_sections ?? []) : []);
  const anyFixed = fixed.size > 0 || (isAi && (a.top_priorities.some((p) => p.deterministic) || a.thirty_day_plan.some((w) => w.deterministic)));
  return (
    <Disclosure id="gmb-audit-analysis"
      title={isAi ? <>Written analysis <AiBadge /></> : "Summary"}
      subtitle={isAi ? `${auditText("ai_written")}${anyFixed ? " Parts marked “From audit checks” use the audit’s own text." : ""}` : auditText("template_unavailable")}>
      <div className="space-y-4">
        {a.executive_summary.length > 0 && (
          <div className="space-y-1.5 text-sm">
            {fixed.has("executive_summary") && <FromChecksLabel />}
            {a.executive_summary.map((s, i) => (
              <p key={i} className="break-words">
                {s.text}
              </p>
            ))}
            {a.overall_interpretation?.text && (
              <p className="text-muted-foreground">
                {fixed.has("overall_interpretation") && <><FromChecksLabel />{" "}</>}
                {a.overall_interpretation.text}
              </p>
            )}
          </div>
        )}
        <StatementList title="More ideas" items={a.opportunities} />
        {a.domain_insights.length > 0 && (
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Area by area</h4>
            <ul className="mt-1.5 space-y-1.5 text-sm">
              {a.domain_insights.map((d, i) => (
                <li key={i} className="break-words">
                  <span className="font-medium">{auditDomainLabel(d.domain, audit.result)}: </span>
                  {plainRefs(d.text)}
                </li>
              ))}
            </ul>
          </div>
        )}
        {a.review_themes.length > 0 && (
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">What customers mention</h4>
            <ul className="mt-1.5 space-y-1.5 text-sm">
              {a.review_themes.map((t, i) => (
                <li key={i} className="break-words">
                  <span className={cn("font-medium", t.sentiment === "COMPLAINT" ? "text-destructive" : "text-emerald-700 dark:text-success")}>
                    {t.sentiment === "COMPLAINT" ? "Complaint" : "Praise"} · {t.theme}:{" "}
                  </span>
                  {t.text}
                </li>
              ))}
            </ul>
          </div>
        )}
        <StatementList title="What you do & where" items={a.local_relevance_insights} />
        <StatementList title="Search terms" items={a.keyword_insights} />
        {a.sendlo_actions.length > 0 && (
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">How Sendlo can help</h4>
            <ul className="mt-1.5 space-y-1.5 text-sm">
              {a.sendlo_actions.map((s, i) => {
                const href = hrefFor(s.feature);
                return (
                  <li key={i} className="break-words">
                    {href ? (
                      <Link href={href} className="text-primary underline-offset-4 hover:underline">
                        {s.text}
                      </Link>
                    ) : (
                      s.text
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </Disclosure>
  );
}

function SourcesSection({ result }: { result: GmbAuditScore }) {
  const keys = AUDIT_SOURCE_ORDER.filter((k) => result.source_status?.[k]);
  if (!keys.length) return null;
  const limited = keys.filter((k) => k !== "SENDLO_CONFIG" && result.source_status[k].state !== "OK").length;
  return (
    <Disclosure id="gmb-audit-sources" title={auditText("what_we_checked")}
      subtitle={`${auditText("what_we_checked_note")}${limited ? ` ${limited} ${limited === 1 ? "source was" : "sources were"} limited.` : ""}`}>
      <ul className="divide-y divide-border text-sm">
        {keys.map((k) => {
          const s = result.source_status[k];
          const ok = s.state === "OK" || s.state === "TRUNCATED";
          return (
            <li key={k} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2">
              <span>{auditSourceLabel(k)}</span>
              <span className={cn("text-xs", ok ? "text-muted-foreground" : "text-amber-800 dark:text-warning")}>
                {auditSourceStateLabel(s.state)}
                {(!ok || s.state === "TRUNCATED") && auditSourceReason(s.reason) ? ` — ${auditSourceReason(s.reason)}` : ""}
              </span>
            </li>
          );
        })}
      </ul>
    </Disclosure>
  );
}

/* ------------------------------------------------------------------------------------ report */

/** The results of a COMPLETED or PARTIAL audit. */
export function AuditReport({ audit, hrefFor }: { audit: GmbAudit; hrefFor: (key: string) => string | null }) {
  const result = audit.result;
  const all = useGmbAuditFindings(audit.id, {});
  const findings = all.data?.findings ?? [];
  const [area, setArea] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  if (!result) return null;
  const issueCount = (result.finding_counts?.FAIL ?? 0) + (result.finding_counts?.PARTIAL ?? 0);

  const scrollToFindings = () => {
    document.getElementById("gmb-audit-findings-section")?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  };
  const openArea = (a: string) => {
    setArea(a);
    setOpenId(null);
    scrollToFindings();
  };
  const openFinding = (f: GmbAuditFinding) => {
    setArea(f.impact_area);
    setOpenId(f.finding_id);
    requestAnimationFrame(() => document.getElementById(`gmb-finding-${f.finding_id}`)?.scrollIntoView?.({ block: "center" }));
  };

  return (
    <div className="space-y-7">
      <Identity audit={audit} />
      {audit.status === "PARTIAL" && <PartialNotice result={result} />}
      <Health audit={audit} result={result} findings={findings}
        riskIsFirst={(() => { const t = topItems(audit, findings)[0]; return !!t && audit.analysis !== null && t.cited.some((f) => capsScore(f, result)); })()} />
      <FixTheseFirst audit={audit} findings={findings} issueCount={issueCount} onOpenFinding={openFinding}
        onSeeAll={() => { setArea(null); setOpenId(null); scrollToFindings(); }} />
      <WorkingWell audit={audit} result={result} />
      <AreaByArea result={result} findings={findings} onOpen={openArea} />
      <NextStep audit={audit} findings={findings} />
      <AuditFindings audit={audit} query={all} hrefFor={hrefFor} area={area} onAreaChange={(a) => { setArea(a); setOpenId(null); }}
        openId={openId} />
      <section aria-labelledby="gmb-audit-more" className="space-y-2.5">
        <SectionHead id="gmb-audit-more" title="More detail" />
        <PerformanceSection audit={audit} findings={findings} />
        <SearchTermsSection audit={audit} />
        <VerificationActionsSection findings={findings} />
        <AnalysisSection audit={audit} hrefFor={hrefFor} />
        <SourcesSection result={result} />
      </section>
      <p className="flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground">
        <Info className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
        {audit.disclaimer}
      </p>
    </div>
  );
}
