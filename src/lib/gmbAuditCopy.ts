import COPY from "@/lib/gmb-audit-copy.json";
import type { GmbAuditFinding } from "@/types/gmb";

/**
 * GMB-AUDIT-UX-2.1: the approved plain-English display copy for the audit report (web + phone).
 *
 * Presentation only — the API, stored audits and AI input keep the catalogue text; the wording is applied when the
 * report is shown, so older audits read the same way. A check id with no entry (a newer check) falls back to the
 * stored text, never to invented wording.
 *
 * `gmb-audit-copy.json` is byte-identical with gmb-service's `app/services/audit/display_copy.json` (the PDF uses
 * it); both test suites pin the SHA-256 of its LF bytes (Git checks it out with LF: `.gitattributes`) so the web
 * report and the PDF can't drift apart.
 */

export interface CheckCopy {
  title: string;
  about: string;
  about_kind: "why" | "what";
  next_step: string;
  next_step_kind: "action" | "tip";
}

type Outcome = "FAIL" | "PARTIAL" | "PASS" | "UNKNOWN" | "NA" | "OBSERVED";
interface OutcomeCopy {
  label: string;
  one: string;
  other: string;
  legend: string;
}

const checks = COPY.checks as Record<string, CheckCopy>;
const outcomes = COPY.outcomes as Record<string, OutcomeCopy>;
const text = COPY.text as Record<string, string>;

export const AUDIT_COPY_VERSION = COPY.version;

export function auditText(key: keyof typeof COPY.text, values: Record<string, string | number> = {}): string {
  return text[key].replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? String(values[k]) : m));
}

export function checkCopy(checkId: string | null | undefined): CheckCopy | null {
  return (checkId && checks[checkId]) || null;
}

/** The finding's plain title, or its stored title for a check the copy doesn't know. */
export function findingTitle(f: Pick<GmbAuditFinding, "check_id" | "title">): string {
  return checkCopy(f.check_id)?.title ?? f.title;
}

/** `{ text, kind }` — "tip" for advice on an informational check; unknown checks keep their stored recommendation. */
export function findingNextStep(f: Pick<GmbAuditFinding, "check_id" | "recommendation">): { text: string; kind: "action" | "tip" } {
  const c = checkCopy(f.check_id);
  return c ? { text: c.next_step, kind: c.next_step_kind } : { text: f.recommendation, kind: "action" };
}

/** "Why this matters" only where the catalogue text already gives a reason; otherwise "What we look at". */
export function findingAbout(f: Pick<GmbAuditFinding, "check_id">): { text: string; kind: "why" | "what" } | null {
  const c = checkCopy(f.check_id);
  return c ? { text: c.about, kind: c.about_kind } : null;
}

export const AUDIT_OUTCOME_ORDER: Outcome[] = ["FAIL", "PARTIAL", "PASS", "UNKNOWN", "NA", "OBSERVED"];

export function outcomeText(outcome: string): string {
  return outcomes[outcome]?.label ?? outcome;
}

export function outcomeLegend(outcome: string): string {
  return outcomes[outcome]?.legend ?? outcome;
}

/** "8 need fixing", "1 needs fixing". */
export function outcomeCount(outcome: string, n: number): string {
  const o = outcomes[outcome];
  return o ? `${n} ${n === 1 ? o.one : o.other}` : `${n} ${outcome}`;
}

export function priorityText(severity: string): string {
  return (COPY.priorities as Record<string, string>)[severity] ?? severity;
}

export function bandCopy(band: string | null | undefined): { label: string; meaning: string } | null {
  return (band && (COPY.bands as Record<string, { label: string; meaning: string }>)[band]) || null;
}

export function areaCopy(area: string): { name: string; description: string } | null {
  return (COPY.areas as Record<string, { name: string; description: string }>)[area] ?? null;
}

export function sourceText(key: string): string {
  return (COPY.sources as Record<string, string>)[key] ?? key;
}

/** A finding's `source` entries are the engine's English labels ("Google Reviews"); show the plain names. */
export function findingSourceText(label: string): string {
  const key = (COPY.source_names as Record<string, string>)[label];
  return key ? sourceText(key) : label;
}

export function sourceStateText(state: string): string {
  return (COPY.source_states as Record<string, string>)[state] ?? state;
}

export function sourceReasonText(reason: string | null | undefined): string | null {
  return (reason && (COPY.source_reasons as Record<string, string>)[reason]) || null;
}

export function sendloActionText(action: { key: string; label: string } | null | undefined): string | null {
  if (!action) return null;
  return (COPY.sendlo_actions as Record<string, string>)[action.key] ?? action.label;
}

/** `(see PHO_001)` in an evidence line keeps the check id and adds that check's plain title; stored text unchanged. */
export function plainRefs(detail: string): string;
export function plainRefs(detail: string | null | undefined): string | null | undefined;
export function plainRefs(detail: string | null | undefined) {
  if (!detail) return detail;
  return detail.replace(/\(see ([A-Z]{3}_\d{3})\)/g, (m, id: string) => {
    const c = checks[id];
    return c ? `(see “${c.title}”, ${id})` : m;
  });
}
