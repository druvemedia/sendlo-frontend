"use client";

import Link from "next/link";
import { Info, ShieldAlert, Sparkles, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { AuditOutcomeBadge, AuditSeverityBadge, AuditStatusBadge, ScoreRing } from "@/components/gmb/audit-badges";
import { AuditFindings, SendloActionLine } from "@/components/gmb/audit-findings";
import { PerformanceSection, SearchTermsSection, VerificationActionsSection } from "@/components/gmb/audit-sections";
import { formatDateTime } from "@/components/gmb/format";
import { useGmbAuditFindings } from "@/hooks/gmb/useGmbAudit";
import {
  AUDIT_SOURCE_ORDER,
  auditBandLabel,
  auditDomainLabel,
  auditDomainScores,
  auditSourceLabel,
  auditSourceReason,
  auditSourceStateLabel,
  confidenceLabel,
  evidenceLines,
  percent,
  priorityFindings,
  riskFindings,
  unavailableSources,
} from "@/lib/gmbAudit";
import type { GmbAudit, GmbAuditAnalysis, GmbAuditDomainScore, GmbAuditFinding, GmbAuditScore } from "@/types/gmb";

function Card({ id, title, subtitle, children, className }: {
  id: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section aria-labelledby={id} className={cn("rounded-2xl border border-border bg-card p-4", className)}>
      <h3 id={id} className="text-[13px] font-semibold">
        {title}
      </h3>
      {subtitle && <p className="mt-0.5 text-[11px] text-muted-foreground">{subtitle}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

/* ------------------------------------------------------------------------------ overview */

function Overview({ audit, result }: { audit: GmbAudit; result: GmbAuditScore }) {
  const score = result.overall_score;
  // A source read only in part (e.g. reviews past the page cap) still lets every check run, so coverage can be
  // 100% — say so, rather than let the number imply every record was read.
  const partlyRead = AUDIT_SOURCE_ORDER.filter((k) => result.source_status?.[k]?.state === "TRUNCATED");
  const conf = confidenceLabel(result.confidence);
  return (
    <section aria-labelledby="gmb-audit-overall" className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <h3 id="gmb-audit-overall" className="sr-only">
        Overall health
      </h3>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <ScoreRing score={score} label={score === null ? "Overall health: insufficient data" : `Overall health score ${score} out of 100`} />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-base font-semibold tracking-tight">GMB Health Score</p>
            <AuditStatusBadge status={audit.status} />
          </div>
          <p className="text-sm">
            {score === null ? (
              <span className="text-muted-foreground">
                Insufficient data — not enough of the profile could be evaluated to give an overall score.
              </span>
            ) : (
              <span className="font-medium">{auditBandLabel(result.overall_band)}</span>
            )}
          </p>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-3" aria-describedby="gmb-audit-coverage-note">
            <div>
              <dt className="text-muted-foreground">Coverage</dt>
              <dd className="font-medium tabular-nums">{result.coverage_pct === null ? "—" : `${result.coverage_pct}%`}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Confidence</dt>
              <dd className="font-medium">
                {conf ?? "—"}
                {result.confidence !== null && <span className="text-muted-foreground"> ({percent(result.confidence)})</span>}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Completed</dt>
              <dd className="font-medium">{formatDateTime(audit.completed_at) ?? "—"}</dd>
            </div>
          </dl>
          <p id="gmb-audit-coverage-note" className="text-[11px] text-muted-foreground">
            Coverage is the share of checks that could be evaluated (weighted by importance) — not the share of your
            Google data that was read.
            {partlyRead.length > 0 && (
              <>
                {" "}
                <span className="font-medium text-foreground">
                  Partly read: {partlyRead.map((k) => auditSourceLabel(k)).join(", ")}
                </span>{" "}
                — not every item was read; see Data collected.
              </>
            )}
          </p>
          {audit.business && (
            <p className="break-words text-xs text-muted-foreground">
              {[audit.business.name, audit.business.primary_category, audit.business.locality].filter(Boolean).join(" · ")}
              {audit.business.early_stage_profile && " · New profile"}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------------------ partial */

function PartialNotice({ result }: { result: GmbAuditScore }) {
  const missing = unavailableSources(result);
  return (
    <div role="status" className="rounded-2xl border border-warning/40 bg-warning/10 p-4">
      <p className="text-sm font-semibold">Audit completed with limited data.</p>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        Some Google data couldn&apos;t be collected, so the areas that depend on it are marked “Insufficient data”
        instead of being scored. Everything else below is a complete result.
      </p>
      {missing.length > 0 && (
        <ul className="mt-2 space-y-0.5 text-xs">
          {missing.map((key) => (
            <li key={key}>
              <span className="font-medium">{auditSourceLabel(key)} data unavailable</span>
              {auditSourceReason(result.source_status[key]?.reason) && (
                <span className="text-muted-foreground"> — {auditSourceReason(result.source_status[key]?.reason)}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* --------------------------------------------------------------------------------- risk */

function RiskSection({ result, findings, analysis }: {
  result: GmbAuditScore;
  findings: GmbAuditFinding[];
  analysis: GmbAuditAnalysis | null;
}) {
  const risks = riskFindings(findings);
  // Only claim "listed first" when the backend really put a capping risk at priority 1 — audits from before
  // GMB-AUDIT-3 could leave it out of the priorities altogether.
  const first = analysis?.top_priorities.length ? [...analysis.top_priorities].sort((a, b) => a.priority - b.priority)[0] : null;
  const byId = new Map(findings.map((f) => [f.finding_id, f]));
  const riskIsFirst = !!first && first.finding_ids.some((id) => capsScore(byId.get(id), result));
  if (result.risk_gate !== "CRITICAL" && result.risk_gate !== "HIGH" && risks.length === 0) return null;
  const critical = result.risk_gate === "CRITICAL";
  const high = result.risk_gate === "HIGH";
  return (
    <section
      aria-labelledby="gmb-audit-risk"
      className={cn(
        "rounded-2xl border p-4",
        critical ? "border-destructive/40 bg-destructive/5" : "border-warning/50 bg-warning/10",
      )}
    >
      <div className="flex items-start gap-2.5">
        {critical ? (
          <ShieldAlert className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden="true" />
        ) : (
          <TriangleAlert className="mt-0.5 size-5 shrink-0 text-amber-700 dark:text-warning" aria-hidden="true" />
        )}
        <div className="min-w-0 space-y-1">
          <p className={cn("text-[11px] font-semibold uppercase tracking-wide", critical ? "text-destructive" : "text-amber-800 dark:text-warning")}>
            {critical ? "Action required" : high ? "Attention" : "For review"}
          </p>
          <h3 id="gmb-audit-risk" className="text-sm font-semibold">
            {critical ? "Critical profile risk detected" : high ? "High-risk issue detected" : "Possible profile risk flagged for review"}
          </h3>
          {(critical || high) && (
            <p className="text-xs text-muted-foreground">
              The health score is capped at {critical ? 40 : 70} until this is resolved.
              {riskIsFirst && " It is listed first in your priorities below."}
            </p>
          )}
        </div>
      </div>
      {risks.length > 0 && (
        <ul className="mt-3 space-y-2">
          {risks.map((f) => (
            <li key={f.finding_id} className="rounded-xl border border-border bg-card p-3 text-sm">
              <div className="flex flex-wrap items-center gap-1.5">
                <AuditSeverityBadge severity={f.severity} />
                <AuditOutcomeBadge outcome={f.outcome} />
              </div>
              <p className="mt-1.5 font-medium">{f.title}</p>
              {f.evidence?.detail && <p className="mt-0.5 text-xs text-muted-foreground">{f.evidence.detail}</p>}
              <p className="mt-1 text-xs">{f.recommendation}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------------------- domains */

function DomainCard({ d, unavailableReason }: { d: GmbAuditDomainScore; unavailableReason: string | null }) {
  const insufficient = d.status !== "SCORED" || d.score === null;
  return (
    <li className="flex items-center gap-3 rounded-xl border border-border bg-card p-3">
      <ScoreRing score={insufficient ? null : d.score} size={56} label={insufficient ? `${d.label}: insufficient data` : `${d.label} score ${d.score} out of 100`} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{d.label}</p>
        {insufficient ? (
          <p className="text-xs text-muted-foreground">Insufficient data{unavailableReason ? ` — ${unavailableReason}` : ""}</p>
        ) : (
          <p className="text-xs text-muted-foreground">
            Coverage {percent(d.coverage)} · Confidence {confidenceLabel(d.confidence)}
          </p>
        )}
        {!insufficient && d.domain === "PERFORMANCE" && (
          <p className="text-[11px] text-muted-foreground">
            Scores whether customers call, click through to your website and ask for directions. Ups and downs are
            shown under Performance on Google and aren&apos;t scored.
          </p>
        )}
        {!insufficient && (d.counts.FAIL ?? 0) + (d.counts.PARTIAL ?? 0) > 0 && (
          <p className="text-[11px] text-muted-foreground">
            {d.counts.FAIL ?? 0} failed · {d.counts.PARTIAL ?? 0} partial · {d.counts.PASS ?? 0} passed
          </p>
        )}
      </div>
    </li>
  );
}

function DomainScores({ result }: { result: GmbAuditScore }) {
  const domains = auditDomainScores(result);
  const perf = result.source_status?.PERFORMANCE;
  const perfReason = perf && perf.state !== "OK" && perf.state !== "TRUNCATED" ? "performance data isn't available yet" : null;
  return (
    <Card id="gmb-audit-domains" title="Scores by area" subtitle="Areas without enough data show “Insufficient data” — they are not scored as zero.">
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {domains.map((d) => (
          <DomainCard key={d.domain} d={d} unavailableReason={d.domain === "PERFORMANCE" ? perfReason : null} />
        ))}
      </ul>
    </Card>
  );
}

/* ---------------------------------------------------------------------------- priorities */

interface PriorityItem {
  key: string;
  title: string;
  why: string | null;
  action: string;
  finding: GmbAuditFinding | undefined;
  /** Inserted by the backend from the audit's fixed check text, not written by AI (GMB-AUDIT-3.2). */
  fromChecks: boolean;
  /** GMB-AUDIT-3 priority fields — `undefined` on older audits, which then fall back to the finding's own data. */
  confidence: number | null;
  evidence: string[];
  ownerAction: boolean | undefined;
  sendloCanHelp: boolean | undefined;
}

/** A failed critical/high risk check while the score is capped — the backend's risk gate (scoring.py). */
function capsScore(f: GmbAuditFinding | undefined, result: GmbAuditScore | null): boolean {
  return (
    !!f &&
    f.impact_area === "RISK" &&
    f.outcome === "FAIL" &&
    (f.severity === "CRITICAL" || f.severity === "HIGH") &&
    (result?.risk_gate === "CRITICAL" || result?.risk_gate === "HIGH")
  );
}

function Chip({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "warning" | "primary" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium",
        tone === "warning" && "bg-warning/15 text-amber-800 dark:text-warning",
        tone === "primary" && "bg-primary/10 text-primary",
        tone === "neutral" && "bg-secondary text-muted-foreground",
      )}
    >
      {children}
    </span>
  );
}

/**
 * GMB-AUDIT-3.2 label for content that comes from the audit's checks rather than AI. Text, not color/icon
 * only. Older audits never carry the flags, so they render exactly as before.
 */
function FromChecksLabel() {
  return (
    <span className="inline-flex items-center rounded-full bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
      From audit checks
    </span>
  );
}

function buildPriorities(analysis: GmbAuditAnalysis | null, findings: GmbAuditFinding[], isAi: boolean): PriorityItem[] {
  const byId = new Map(findings.map((f) => [f.finding_id, f]));
  if (analysis && analysis.top_priorities.length > 0) {
    return [...analysis.top_priorities]
      .sort((a, b) => a.priority - b.priority)
      .slice(0, 5)
      .map((p, i) => ({
        key: `p-${i}`,
        title: p.title,
        why: p.why_it_matters,
        action: p.recommended_action,
        finding: p.finding_ids.map((id) => byId.get(id)).find(Boolean),
        // Within an AI answer only: a TEMPLATE answer is evidence-based as a whole.
        fromChecks: isAi && p.deterministic === true,
        confidence: typeof p.confidence === "number" ? p.confidence : null,
        evidence: Array.isArray(p.evidence) ? p.evidence.filter((e) => typeof e === "string" && e) : [],
        ownerAction: typeof p.owner_action_required === "boolean" ? p.owner_action_required : undefined,
        sendloCanHelp: typeof p.sendlo_can_assist === "boolean" ? p.sendlo_can_assist : undefined,
      }));
  }
  return priorityFindings(findings)
    .slice(0, 5)
    .map((f) => ({
      key: f.finding_id,
      title: f.title,
      why: f.evidence?.detail ?? null,
      action: f.recommendation,
      finding: f,
      fromChecks: false,
      confidence: null,
      evidence: [],
      ownerAction: undefined,
      sendloCanHelp: undefined,
    }));
}

function TopPriorities({ audit, findings, hrefFor }: {
  audit: GmbAudit;
  findings: GmbAuditFinding[];
  hrefFor: (key: string) => string | null;
}) {
  // The backend's order is kept as-is: a score-capping risk is always priority 1 there, never re-sorted here.
  const items = buildPriorities(audit.analysis, findings, audit.analysis_source === "AI");
  const ownerCount = items.filter((x) => x.ownerAction === true).length;
  const helpCount = items.filter((x) => x.sendloCanHelp === true).length;
  const hasSplit = items.some((x) => x.ownerAction !== undefined || x.sendloCanHelp !== undefined);
  return (
    <Card id="gmb-audit-priorities" title="Top priorities" subtitle="The most important things to fix first, in order.">
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No failed or partly met checks — nothing urgent to fix.</p>
      ) : (
        <>
        {hasSplit && (
          <p className="mb-2.5 text-xs text-muted-foreground">
            {ownerCount} {ownerCount === 1 ? "needs" : "need"} action from you outside Sendlo (for example on Google) ·{" "}
            {helpCount} Sendlo can help with
          </p>
        )}
        <ol className="space-y-2.5">
          {items.map((item, i) => {
            const f = item.finding;
            const lines = evidenceLines(f?.evidence?.values).slice(0, 3);
            const capping = capsScore(f, audit.result);
            const evidence = item.evidence.length > 0 ? item.evidence : f?.evidence?.detail ? [f.evidence.detail] : [];
            const confidence = item.confidence ?? f?.confidence ?? null;
            return (
              <li key={item.key} className={cn("rounded-xl border p-3", capping ? "border-warning/60 bg-warning/5" : "border-border")}>
                <div className="flex items-start gap-3">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {f && <AuditSeverityBadge severity={f.severity} />}
                      {f && <AuditOutcomeBadge outcome={f.outcome} />}
                      {f && <span className="text-[11px] text-muted-foreground">{auditDomainLabel(f.impact_area, audit.result)}</span>}
                      {item.fromChecks && <FromChecksLabel />}
                      {capping && (
                        <Chip tone="warning">
                          <TriangleAlert className="size-3" aria-hidden="true" />
                          Caps your health score — fix first
                        </Chip>
                      )}
                    </div>
                    <p className="break-words text-sm font-medium">{item.title}</p>
                    {f && <p className="text-xs text-muted-foreground">{f.current_state}</p>}
                    {item.why && (
                      <p className="text-sm">
                        <span className="font-medium">Why it matters: </span>
                        {item.why}
                      </p>
                    )}
                    <p className="text-sm">
                      <span className="font-medium">Recommendation: </span>
                      {item.action}
                    </p>
                    {evidence.filter((e) => e !== item.why).length > 0 && (
                      <div className="text-xs">
                        <span className="font-medium">Evidence: </span>
                        {evidence.filter((e) => e !== item.why).join(" · ")}
                      </div>
                    )}
                    {lines.length > 0 && <p className="break-words text-[11px] text-muted-foreground">{lines.join(" · ")}</p>}
                    {(item.ownerAction !== undefined || item.sendloCanHelp !== undefined) && (
                      <div role="group" aria-label="Who does this" className="flex flex-wrap gap-1.5">
                        {item.ownerAction && <Chip>You need to act (outside Sendlo)</Chip>}
                        {item.sendloCanHelp && <Chip tone="primary">Sendlo can help</Chip>}
                      </div>
                    )}
                    {confidence !== null && <p className="text-[11px] text-muted-foreground">Confidence {percent(confidence)}</p>}
                    {f && <SendloActionLine action={f.sendlo_action} hrefFor={hrefFor} />}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
        </>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------------------ analysis */

function StatementList({ title, items }: { title: string; items: Array<{ text: string }> }) {
  if (!items.length) return null;
  return (
    <div>
      <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h4>
      <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm">
        {items.map((s, i) => (
          <li key={i} className="break-words">
            {s.text}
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
      <Card id="gmb-audit-analysis" title="Analysis">
        <p className="text-sm text-muted-foreground">
          The written analysis is kept for a limited time and is no longer available for this audit. The scores and
          findings are unchanged — run a new audit for a fresh analysis.
        </p>
      </Card>
    );
  }
  const plan = [...a.thirty_day_plan].sort((x, y) => x.week - y.week);
  // GMB-AUDIT-3.2: parts of an AI answer the backend replaced with its evidence-based text. Only meaningful
  // for AI answers — a TEMPLATE answer is labelled as a whole below.
  const fixed = new Set(isAi ? (a.deterministic_sections ?? []) : []);
  const anyFixed = fixed.size > 0 || (isAi && (a.top_priorities.some((p) => p.deterministic) || plan.some((w) => w.deterministic)));
  return (
    <Card
      id="gmb-audit-analysis"
      title={
        <span className="inline-flex items-center gap-1.5">
          {isAi && <Sparkles className="size-3.5 text-primary" aria-hidden="true" />}
          {isAi ? "AI analysis" : "Evidence-based summary"}
        </span>
      }
      subtitle={
        isAi
          ? anyFixed
            ? "Written by AI from the audit's findings, except parts marked \u201cFrom audit checks\u201d. The scores and findings above are the factual audit."
            : "Written by AI from the audit's findings. It explains and prioritises — the scores and findings above are the factual audit."
          : undefined
      }
    >
      <div className="space-y-4">
        {!isAi && (
          <p role="note" className="flex items-start gap-2 rounded-xl bg-secondary/60 p-3 text-xs">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            AI analysis is currently unavailable. Showing the audit&apos;s evidence-based recommendations instead.
          </p>
        )}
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
                {fixed.has("overall_interpretation") && (
                  <>
                    <FromChecksLabel />{" "}
                  </>
                )}
                {a.overall_interpretation.text}
              </p>
            )}
          </div>
        )}
        <StatementList title="Strengths" items={a.strengths} />
        <StatementList title="Opportunities" items={a.opportunities} />
        {a.domain_insights.length > 0 && (
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">By area</h4>
            <ul className="mt-1.5 space-y-1.5 text-sm">
              {a.domain_insights.map((d, i) => (
                <li key={i} className="break-words">
                  <span className="font-medium">{auditDomainLabel(d.domain, audit.result)}: </span>
                  {d.text}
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
        <StatementList title="Local relevance" items={a.local_relevance_insights} />
        <StatementList title="Search terms" items={a.keyword_insights} />
        {plan.length > 0 && (
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">30-day plan</h4>
            <ol className="mt-1.5 space-y-1.5 text-sm">
              {plan.map((w, i) => (
                <li key={i} className="flex gap-2">
                  <span className="shrink-0 font-medium tabular-nums">Week {w.week}</span>
                  <span className="min-w-0 break-words">
                    {w.action}
                    {isAi && w.deterministic && (
                      <>
                        {" "}
                        <FromChecksLabel />
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}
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
    </Card>
  );
}

/* ------------------------------------------------------------------------------- sources */

function SourcesSection({ result }: { result: GmbAuditScore }) {
  const keys = AUDIT_SOURCE_ORDER.filter((k) => result.source_status?.[k]);
  if (!keys.length) return null;
  return (
    <Card id="gmb-audit-sources" title="Data collected" subtitle="What this audit could read, fresh from Google, when it ran.">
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
    </Card>
  );
}

/* --------------------------------------------------------------------------------- report */

/** The results of a COMPLETED or PARTIAL audit. */
export function AuditReport({ audit, hrefFor }: { audit: GmbAudit; hrefFor: (key: string) => string | null }) {
  const result = audit.result;
  // The unfiltered list is shared with the findings section's "All" view (same cache key).
  const all = useGmbAuditFindings(audit.id, {});
  const findings = all.data?.findings ?? [];
  if (!result) return null;

  return (
    <div className="space-y-4">
      {audit.status === "PARTIAL" && <PartialNotice result={result} />}
      <Overview audit={audit} result={result} />
      <RiskSection result={result} findings={findings} analysis={audit.analysis} />
      <DomainScores result={result} />
      <TopPriorities audit={audit} findings={findings} hrefFor={hrefFor} />
      <PerformanceSection audit={audit} findings={findings} />
      <SearchTermsSection audit={audit} />
      <VerificationActionsSection findings={findings} />
      <AnalysisSection audit={audit} hrefFor={hrefFor} />
      <AuditFindings audit={audit} hrefFor={hrefFor} />
      <SourcesSection result={result} />
      <p className="text-[11px] leading-relaxed text-muted-foreground">{audit.disclaimer}</p>
    </div>
  );
}
