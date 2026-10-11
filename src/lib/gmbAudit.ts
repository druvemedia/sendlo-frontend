import { ApiError } from "@/services/error";
import { gmbErrorMessage } from "@/lib/gmbErrors";
import type {
  GmbAudit,
  GmbAuditDomainScore,
  GmbAuditFinding,
  GmbAuditRiskScore,
  GmbAuditScore,
} from "@/types/gmb";

/**
 * GMB-AUDIT-1 display rules, kept pure so the panel, its tests and any later report page apply them the
 * same way. The backend is the only source of truth for status, outcomes and scores; nothing here invents a
 * number — a missing score stays missing ("Insufficient data"), never 0.
 */

/* ---------------------------------------------------------------------------------- lifecycle */

export const ACTIVE_AUDIT_STATUSES = ["QUEUED", "COLLECTING", "ANALYZING", "AI_ANALYZING"] as const;

/** Terminal when the backend says so; an unknown status is treated as terminal so it can't poll forever. */
export function isAuditActive(audit: Pick<GmbAudit, "status" | "is_terminal"> | undefined): boolean {
  if (!audit || audit.is_terminal) return false;
  return (ACTIVE_AUDIT_STATUSES as readonly string[]).includes(audit.status);
}

/** Polling cadence. The worker commits after every stage and a run takes tens of seconds, so 4s is enough to
 * show each stage without hammering the API; after a failed poll it backs off to 15s. */
export const AUDIT_POLL_MS = 4_000;
export const AUDIT_POLL_BACKOFF_MS = 15_000;

export function auditPollInterval(audit: GmbAudit | undefined, lastPollFailed: boolean): number | false {
  if (!audit) return false;
  if (!isAuditActive(audit)) return false;
  return lastPollFailed ? AUDIT_POLL_BACKOFF_MS : AUDIT_POLL_MS;
}

export interface AuditStep {
  key: string;
  label: string;
  state: "done" | "current" | "pending";
}

const STEPS: Array<{ key: string; label: string }> = [
  { key: "QUEUED", label: "Audit queued" },
  { key: "COLLECTING", label: "Collecting Google data" },
  { key: "ANALYZING", label: "Analyzing profile" },
  { key: "AI_ANALYZING", label: "Running AI analysis" },
  { key: "DONE", label: "Preparing results" },
];

/** The step list for the progress screen, derived only from the backend status. */
export function auditSteps(status: string): AuditStep[] {
  const index = STEPS.findIndex((s) => s.key === status);
  const current = index === -1 ? STEPS.length - 1 : index;
  const terminal = index === -1;
  return STEPS.map((s, i) => ({
    ...s,
    state: terminal || i < current ? "done" : i === current ? "current" : "pending",
  }));
}

const STATUS_LABELS: Record<string, string> = {
  QUEUED: "Queued",
  COLLECTING: "Collecting Google data",
  ANALYZING: "Analyzing profile",
  AI_ANALYZING: "Running AI analysis",
  COMPLETED: "Completed",
  PARTIAL: "Completed with limited data",
  FAILED: "Failed",
};

export function auditStatusLabel(status: string): string {
  return STATUS_LABELS[status] ?? status;
}

const FAILURE_COPY: Record<string, string> = {
  location_unavailable:
    "This location's Google profile wasn't available when the audit ran. Refresh your locations, then try again.",
  account_disconnected: "Your Google Business connection needs attention. Reconnect Google, then run the audit again.",
  google_auth_failed: "Google didn't accept Sendlo's access to this account. Reconnect Google, then run the audit again.",
  no_google_data: "Google didn't return any data for this profile, so there was nothing to audit. Please try again later.",
  internal_error: "Something went wrong while running the audit. Please try again.",
  max_attempts_exceeded: "The audit couldn't be completed after several attempts. Please try again later.",
};

/** User-safe copy for a FAILED audit's `failure_reason` — never the raw token. */
export function auditFailureMessage(reason: string | null | undefined): string {
  return (reason && FAILURE_COPY[reason]) || "The audit couldn't be completed. Please try again.";
}

/** Failures the owner fixes by reconnecting Google (vs. refreshing locations / retrying later). */
export function failureNeedsReconnect(reason: string | null | undefined): boolean {
  return reason === "account_disconnected" || reason === "google_auth_failed";
}

/* ----------------------------------------------------------------------------- create errors */

export type AuditStartErrorKind = "disconnected" | "expired" | "not_found" | "rate_limited" | "invalid" | "other";

export function auditStartErrorKind(error: unknown): AuditStartErrorKind {
  if (!(error instanceof ApiError)) return "other";
  if (error.status === 409 && error.code === "ACCOUNT_DISCONNECTED") return "disconnected";
  if (error.status === 409 && error.code === "LOCATION_CONTENT_EXPIRED") return "expired";
  if (error.status === 404) return "not_found";
  if (error.status === 429) return "rate_limited";
  if (error.status === 422) return "invalid";
  return "other";
}

export function auditStartErrorMessage(error: unknown): string {
  switch (auditStartErrorKind(error)) {
    case "disconnected":
      return "Your Google Business connection needs attention. Reconnect Google to continue.";
    case "expired":
      return "This Google Business Profile needs to be reconnected before a new audit can run. Refresh your locations to load it again.";
    case "not_found":
      return "This location isn't available on your account any more. Refresh your locations and choose it again.";
    case "rate_limited":
      return "You've started too many audits recently. Please try again shortly.";
    case "invalid":
      // Only a frontend/backend contract mismatch can cause this — the body is just the location id.
      return "Sendlo couldn't start the audit because of an app error. Please reload the page and try again.";
    default:
      return gmbErrorMessage(error);
  }
}

/** GMB-AUDIT-4: user-safe copy for a failed PDF download — never the raw server text. */
export function auditReportErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return "The report couldn't be downloaded. Check your connection and try again.";
  if (error.status === 404) return "This report isn't available any more — audits are kept for 30 days.";
  if (error.status === 409 && error.code === "AUDIT_NOT_FINISHED") return "This audit is still running. The report is ready once it finishes.";
  if (error.status === 409) return "This audit didn't produce a result, so there is no report to download.";
  if (error.status === 429) return "Too many downloads in a short time. Please try again in a minute.";
  return "The report couldn't be generated. Please try again.";
}

/** How long the Start button stays disabled after a 429 (no `Retry-After` is sent; the window is 60s). */
export const AUDIT_RATE_LIMIT_COOLDOWN_MS = 60_000;

/* ------------------------------------------------------------------------------- scores */

export const AUDIT_DOMAIN_ORDER = [
  "PROFILE",
  "CATEGORIES",
  "SERVICES",
  "REPUTATION",
  "PHOTOS",
  "POSTS",
  "LOCAL_RELEVANCE",
  "PERFORMANCE",
] as const;

const DOMAIN_FALLBACK_LABELS: Record<string, string> = {
  PROFILE: "Profile Health",
  CATEGORIES: "Categories",
  SERVICES: "Services",
  REPUTATION: "Reputation",
  PHOTOS: "Photos",
  POSTS: "Posts & Content",
  LOCAL_RELEVANCE: "Local Relevance",
  PERFORMANCE: "Performance",
  RISK: "Risk & Policy",
};

export function auditDomainLabel(domain: string, result?: GmbAuditScore | null): string {
  const fromResult = result?.domain_scores?.[domain]?.label;
  return fromResult || DOMAIN_FALLBACK_LABELS[domain] || domain;
}

export function isRiskScore(value: GmbAuditDomainScore | GmbAuditRiskScore | undefined): value is GmbAuditRiskScore {
  return value?.status === "GATE";
}

/** The eight weighted domains in report order (risk excluded — it is a gate, shown separately). */
export function auditDomainScores(result: GmbAuditScore): GmbAuditDomainScore[] {
  const out: GmbAuditDomainScore[] = [];
  for (const key of AUDIT_DOMAIN_ORDER) {
    const value = result.domain_scores[key];
    if (value && !isRiskScore(value)) out.push(value);
  }
  return out;
}

const BAND_LABELS: Record<string, string> = {
  EXCELLENT: "Excellent",
  GOOD: "Good",
  NEEDS_ATTENTION: "Needs attention",
  POOR: "Poor",
  ACTION_REQUIRED: "Action required",
  INSUFFICIENT_DATA: "Insufficient data",
};

export function auditBandLabel(band: string): string {
  return BAND_LABELS[band] ?? band;
}

export type ScoreTone = "good" | "ok" | "warn" | "bad" | "none";

export function scoreTone(score: number | null | undefined): ScoreTone {
  if (score === null || score === undefined) return "none";
  if (score >= 85) return "good";
  if (score >= 70) return "ok";
  if (score >= 50) return "warn";
  return "bad";
}

export function percent(value: number | null | undefined): string | null {
  if (value === null || value === undefined || Number.isNaN(value)) return null;
  return `${Math.round(value * 100)}%`;
}

export function confidenceLabel(value: number | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  return value >= 0.8 ? "High" : value >= 0.6 ? "Medium" : "Low";
}

/* ------------------------------------------------------------------------------ sources */

const SOURCE_LABELS: Record<string, string> = {
  PROFILE: "Business profile",
  CATEGORIES: "Categories",
  GOOGLE_UPDATED: "Google-suggested updates",
  ATTRIBUTES: "Attributes",
  REVIEWS: "Reviews",
  LOCAL_POSTS: "Posts",
  MEDIA: "Photos & media",
  PERFORMANCE: "Performance",
  VERIFICATION: "Verification",
  ACTION_LINKS: "Booking & ordering links",
  SENDLO_CONFIG: "Sendlo settings",
};

export const AUDIT_SOURCE_ORDER = Object.keys(SOURCE_LABELS);

export function auditSourceLabel(source: string): string {
  return SOURCE_LABELS[source] ?? source;
}

const SOURCE_REASON_COPY: Record<string, string> = {
  performance_api_not_enabled: "Performance data isn't enabled for Sendlo yet.",
  performance_permission_denied: "Google didn't allow Sendlo to read performance data.",
  permission_denied: "Google didn't allow Sendlo to read this.",
  not_found: "Google couldn't find this data for the profile.",
  rate_limited: "Google was limiting requests at the time.",
  auth_expired: "Google access had expired at the time.",
  google_error: "Google returned an error.",
  profile_unavailable: "Skipped because the business profile couldn't be read.",
  api_not_enabled: "This Google data isn't enabled for Sendlo yet.",
  verification_disabled: "Verification details are turned off in Sendlo.",
  place_actions_disabled: "Booking and ordering links are turned off in Sendlo.",
  page_cap_reached: "Only the most recent items were read.",
};

export function auditSourceStateLabel(state: string): string {
  switch (state) {
    case "OK":
      return "Collected";
    case "TRUNCATED":
      return "Partly collected";
    case "UNAVAILABLE":
      return "Unavailable";
    case "SKIPPED":
      return "Skipped";
    case "FAILED":
      return "Couldn't collect";
    default:
      return state;
  }
}

export function auditSourceReason(reason: string | null | undefined): string | null {
  if (!reason) return null;
  return SOURCE_REASON_COPY[reason] ?? null;
}

/** The Google sources that didn't deliver usable data — what a PARTIAL audit is "limited" by. */
export function unavailableSources(result: GmbAuditScore): string[] {
  return AUDIT_SOURCE_ORDER.filter((key) => {
    const s = result.source_status?.[key];
    return key !== "SENDLO_CONFIG" && s && s.state !== "OK" && s.state !== "TRUNCATED";
  });
}

/* ----------------------------------------------------------------------------- findings */

const OUTCOME_LABELS: Record<string, string> = {
  PASS: "Passed",
  PARTIAL: "Partly met",
  FAIL: "Failed",
  UNKNOWN: "Not evaluated (data unavailable)",
  NA: "Not applicable",
  OBSERVED: "For information",
};

export function auditOutcomeLabel(outcome: string): string {
  return OUTCOME_LABELS[outcome] ?? outcome;
}

const SEVERITY_LABELS: Record<string, string> = {
  CRITICAL: "Critical",
  HIGH: "High",
  MEDIUM: "Medium",
  LOW: "Low",
  INFO: "Info",
};

export function auditSeverityLabel(severity: string): string {
  return SEVERITY_LABELS[severity] ?? severity;
}

const SEVERITY_RANK: Record<string, number> = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1, INFO: 0 };
const DOMAIN_WEIGHT: Record<string, number> = {
  PROFILE: 20,
  CATEGORIES: 10,
  SERVICES: 10,
  REPUTATION: 20,
  PHOTOS: 10,
  POSTS: 10,
  LOCAL_RELEVANCE: 5,
  PERFORMANCE: 15,
};

/**
 * Failed / partly-met findings in the backend's own priority order (`ai.py::_priority_findings`): risk first,
 * then severity, FAIL before PARTIAL, then domain weight; ties keep catalogue order. INFO is never a priority.
 * Used only when the AI/template narrative is unavailable (evidence expired).
 */
export function priorityFindings(findings: GmbAuditFinding[]): GmbAuditFinding[] {
  const candidates = findings.filter((f) => (f.outcome === "FAIL" || f.outcome === "PARTIAL") && f.severity !== "INFO");
  const key = (f: GmbAuditFinding) => [
    f.impact_area === "RISK" ? 1 : 0,
    SEVERITY_RANK[f.severity] ?? 0,
    f.outcome === "FAIL" ? 1 : 0,
    DOMAIN_WEIGHT[f.impact_area] ?? 0,
  ];
  return [...candidates].sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return kb[i] - ka[i];
    return 0;
  });
}

/** Failed risk findings drive the risk banner. */
export function riskFindings(findings: GmbAuditFinding[]): GmbAuditFinding[] {
  return findings.filter((f) => f.impact_area === "RISK" && (f.outcome === "FAIL" || f.outcome === "PARTIAL"));
}

/** A finding's measured values, flattened to short `label: value` lines. Review excerpts (REV_021) are
 * left out on purpose — they are review text, shown only through the narrative's review themes. */
export function evidenceLines(values: Record<string, unknown> | undefined | null): string[] {
  if (!values) return [];
  const out: string[] = [];
  for (const [key, value] of Object.entries(values)) {
    if (key === "excerpts") continue;
    const label = key.replace(/_/g, " ");
    if (value === null || value === undefined || value === "") continue;
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      out.push(`${label}: ${String(value)}`);
    } else if (Array.isArray(value) && value.every((v) => typeof v === "string" || typeof v === "number")) {
      if (value.length) out.push(`${label}: ${value.slice(0, 12).join(", ")}${value.length > 12 ? ", …" : ""}`);
    }
  }
  return out.slice(0, 8);
}

/* ------------------------------------------------------------------------- Sendlo actions */

export type AuditActionTarget =
  | { kind: "gmb"; section: "posts" | "post-series" | "reviews" | "locations" }
  | { kind: "route"; href: string };

/** Where an AVAILABLE Sendlo action lives in the app. Planned (`SENDLO_FUTURE`) actions have no target. */
const ACTION_TARGETS: Record<string, AuditActionTarget> = {
  POST_CREATION: { kind: "gmb", section: "posts" },
  POST_IMAGES: { kind: "gmb", section: "posts" },
  POST_CTA: { kind: "gmb", section: "posts" },
  POST_SERIES: { kind: "gmb", section: "post-series" },
  REVIEW_REPLIES: { kind: "gmb", section: "reviews" },
  REVIEW_AUTOMATION: { kind: "gmb", section: "locations" },
  BUSINESS_CONTEXT: { kind: "gmb", section: "locations" },
  OWNER_SERVICES: { kind: "gmb", section: "locations" },
  REVIEW_COLLECTOR: { kind: "route", href: "/reviews" },
};

export function auditActionTarget(key: string | null | undefined): AuditActionTarget | null {
  if (!key) return null;
  return ACTION_TARGETS[key] ?? null;
}

/* --------------------------------------------------------------------- session memory */

/**
 * The last audit started or opened per location, IN MEMORY only (per tab, gone on reload — the URL's
 * `?audit=` covers a reload). Lets "leave the Audit tab and come back" find a running audit again without
 * a list endpoint and without writing audit ids to browser storage.
 */
const lastAuditByLocation = new Map<string, string>();

export function rememberAudit(locationId: string, auditId: string) {
  lastAuditByLocation.set(locationId, auditId);
}

export function recalledAudit(locationId: string): string | undefined {
  return lastAuditByLocation.get(locationId);
}

export function forgetAudit(locationId: string) {
  lastAuditByLocation.delete(locationId);
}

/** Test-only. */
export function resetAuditMemory() {
  lastAuditByLocation.clear();
}

/* --------------------------------------------------------------- GMB-AUDIT-2 performance */

export interface PerformanceTrendTile {
  key: string;
  label: string;
  current: number;
  previous: number;
  changePct: number | null;
  direction: "up" | "down" | "flat" | null;
  period: { from: string; to: string } | null;
  previousPeriod: { from: string; to: string } | null;
}

const TREND_CHECKS: Array<[string, string]> = [
  ["PER_001", "Profile impressions"],
  ["PER_003", "Calls"],
  ["PER_005", "Website clicks"],
  ["PER_004", "Direction requests"],
];

function period(value: unknown): { from: string; to: string } | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  return typeof v.from === "string" && typeof v.to === "string" ? { from: v.from, to: v.to } : null;
}

/** "Last 28 days vs the 28 before" tiles, straight from the PER findings' evidence. A trend the audit could not
 * compute (no data, no earlier period, evidence expired) is left out — never shown as 0. */
export function performanceTrendTiles(findings: GmbAuditFinding[]): PerformanceTrendTile[] {
  const out: PerformanceTrendTile[] = [];
  for (const [checkId, label] of TREND_CHECKS) {
    const f = findings.find((x) => x.check_id === checkId);
    const v = f?.evidence?.values;
    if (!f || f.outcome !== "OBSERVED" || !v) continue;
    const current = v.last_28_days;
    const previous = v.previous_28_days;
    if (typeof current !== "number" || typeof previous !== "number") continue;
    const direction = v.direction === "up" || v.direction === "down" || v.direction === "flat" ? v.direction : null;
    out.push({
      key: checkId,
      label,
      current,
      previous,
      changePct: typeof v.change_pct === "number" ? v.change_pct : null,
      direction,
      period: period(v.current_period),
      previousPeriod: period(v.previous_period),
    });
  }
  return out;
}

/** "Sep 10 – Oct 7, 2026" style label for an ISO date range. */
export function formatPeriod(p: { from: string; to: string } | null | undefined): string | null {
  if (!p) return null;
  const from = new Date(`${p.from}T00:00:00`);
  const to = new Date(`${p.to}T00:00:00`);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return null;
  const sameYear = from.getFullYear() === to.getFullYear();
  const a = from.toLocaleDateString(undefined, { month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }) });
  const b = to.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  return `${a} – ${b}`;
}

/** "Jul – Sep 2026" for a keyword month range ("YYYY-MM"). */
export function formatMonthRange(m: { from_month: string; to_month: string } | null | undefined): string | null {
  if (!m) return null;
  const parse = (ym: string) => new Date(`${ym}-01T00:00:00`);
  const a = parse(m.from_month);
  const b = parse(m.to_month);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return null;
  const sameYear = a.getFullYear() === b.getFullYear();
  const left = a.toLocaleDateString(undefined, { month: "short", ...(sameYear ? {} : { year: "numeric" }) });
  const right = b.toLocaleDateString(undefined, { month: "short", year: "numeric" });
  return m.from_month === m.to_month ? right : `${left} – ${right}`;
}

/** The finding for one check, if this audit ran it. Older (AUDIT-1) audits simply lack the AUDIT-2 checks. */
export function findingByCheck(findings: GmbAuditFinding[], checkId: string): GmbAuditFinding | undefined {
  return findings.find((f) => f.check_id === checkId);
}
