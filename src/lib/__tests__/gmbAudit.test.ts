import { describe, expect, it } from "vitest";
import { ApiError } from "@/services/error";
import {
  AUDIT_POLL_BACKOFF_MS,
  AUDIT_POLL_MS,
  auditDomainScores,
  auditFailureMessage,
  auditPollInterval,
  auditStartErrorKind,
  auditStartErrorMessage,
  auditSteps,
  evidenceLines,
  isAuditActive,
  priorityFindings,
  unavailableSources,
} from "@/lib/gmbAudit";
import { makeAudit, makeAuditFinding, makeAuditResult, makeRunningAudit } from "@/test/gmb-test-utils";

const err = (status: number, code?: string) => new ApiError(status, "m", code ? [{ code, message: "m" }] : [], "req-1");

describe("lifecycle", () => {
  it.each(["QUEUED", "COLLECTING", "ANALYZING", "AI_ANALYZING"])("%s is active and polls every 4s", (status) => {
    const a = makeRunningAudit(status);
    expect(isAuditActive(a)).toBe(true);
    expect(auditPollInterval(a, false)).toBe(AUDIT_POLL_MS);
    expect(auditPollInterval(a, true)).toBe(AUDIT_POLL_BACKOFF_MS);
  });

  it.each(["COMPLETED", "PARTIAL", "FAILED"])("%s is terminal and never polls", (status) => {
    const a = makeAudit({ status, is_terminal: true });
    expect(isAuditActive(a)).toBe(false);
    expect(auditPollInterval(a, false)).toBe(false);
  });

  it("an unknown status never polls forever", () => {
    expect(isAuditActive(makeAudit({ status: "SOMETHING_NEW", is_terminal: false }))).toBe(false);
  });

  it("steps follow the backend status only", () => {
    expect(auditSteps("QUEUED").map((s) => s.state)).toEqual(["current", "pending", "pending", "pending", "pending"]);
    expect(auditSteps("ANALYZING").map((s) => s.state)).toEqual(["done", "done", "current", "pending", "pending"]);
    expect(auditSteps("AI_ANALYZING").map((s) => s.state)).toEqual(["done", "done", "done", "current", "pending"]);
    expect(auditSteps("PARTIAL").every((s) => s.state === "done")).toBe(true);
  });
});

describe("start errors", () => {
  it("maps each documented create failure", () => {
    expect(auditStartErrorKind(err(409, "ACCOUNT_DISCONNECTED"))).toBe("disconnected");
    expect(auditStartErrorKind(err(409, "LOCATION_CONTENT_EXPIRED"))).toBe("expired");
    expect(auditStartErrorKind(err(404))).toBe("not_found");
    expect(auditStartErrorKind(err(429))).toBe("rate_limited");
    expect(auditStartErrorKind(err(422))).toBe("invalid");
    expect(auditStartErrorKind(new Error("x"))).toBe("other");
  });

  it("copy is human-readable and never the backend message", () => {
    expect(auditStartErrorMessage(err(409, "ACCOUNT_DISCONNECTED"))).toBe(
      "Your Google Business connection needs attention. Reconnect Google to continue.",
    );
    expect(auditStartErrorMessage(err(409, "LOCATION_CONTENT_EXPIRED"))).toMatch(/needs to be reconnected before a new audit can run/);
    expect(auditStartErrorMessage(err(429))).toBe("You've started too many audits recently. Please try again shortly.");
    expect(auditStartErrorMessage(new ApiError(422, "location_id: extra fields not permitted", [], null))).not.toMatch(/extra fields/);
  });

  it("every failure_reason gets user-safe copy; unknown reasons never leak", () => {
    for (const r of ["location_unavailable", "account_disconnected", "google_auth_failed", "no_google_data", "internal_error", "max_attempts_exceeded"]) {
      expect(auditFailureMessage(r)).not.toContain(r);
    }
    expect(auditFailureMessage("psycopg.errors.UndefinedColumn")).toBe("The audit couldn't be completed. Please try again.");
  });
});

describe("results", () => {
  it("domain scores come in report order, without the risk gate", () => {
    const keys = auditDomainScores(makeAuditResult()).map((d) => d.domain);
    expect(keys).toEqual(["PROFILE", "CATEGORIES", "SERVICES", "REPUTATION", "PHOTOS", "POSTS", "LOCAL_RELEVANCE", "PERFORMANCE"]);
  });

  it("an unavailable source is listed; Sendlo config and OK/TRUNCATED sources are not", () => {
    const result = makeAuditResult();
    result.source_status.REVIEWS = { state: "TRUNCATED", reason: null, fetched_at: null };
    result.source_status.SENDLO_CONFIG = { state: "FAILED", reason: null, fetched_at: null };
    expect(unavailableSources(result)).toEqual(["PERFORMANCE"]);
  });

  it("priorities follow the backend order: risk, severity, FAIL before PARTIAL, domain weight; INFO excluded", () => {
    const f = (id: string, over: Parameters<typeof makeAuditFinding>[0]) => makeAuditFinding({ finding_id: id, ...over });
    const ordered = priorityFindings([
      f("a", { severity: "MEDIUM", outcome: "FAIL", impact_area: "PHOTOS" }),
      f("b", { severity: "HIGH", outcome: "PARTIAL", impact_area: "PROFILE" }),
      f("c", { severity: "HIGH", outcome: "FAIL", impact_area: "POSTS" }),
      f("d", { severity: "HIGH", outcome: "FAIL", impact_area: "PROFILE" }),
      f("e", { severity: "LOW", outcome: "FAIL", impact_area: "RISK" }),
      f("f", { severity: "INFO", outcome: "FAIL", impact_area: "PROFILE" }),
      f("g", { severity: "CRITICAL", outcome: "PASS", impact_area: "PROFILE" }),
    ]).map((x) => x.finding_id);
    expect(ordered).toEqual(["e", "d", "c", "b", "a"]);
  });

  it("evidence lines skip review excerpts and nested objects", () => {
    expect(
      evidenceLines({ excerpts: [{ ref: "R1", text: "great" }], days_since_last_post: 47, labels: ["a", "b"], hours: { mon: 1 } }),
    ).toEqual(["days since last post: 47", "labels: a, b"]);
  });
});
