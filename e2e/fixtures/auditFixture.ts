/**
 * A finished GMB-AUDIT-2 audit (PARTIAL, AI analysis, Performance + search terms + verification + links), shaped
 * exactly like `GET /gmb/audits/{id}` and its findings at backend 82a459c. E2E only — no vitest imports.
 */
const finding = (n: number, check_id: string, impact_area: string, outcome: string, severity: string, title: string,
  detail: string, values: Record<string, unknown> = {}, sendlo_action: Record<string, string> | null = null) => ({
  finding_id: `F-${String(n).padStart(3, "0")}`, audit_id: "aud-e2e", check_id, rule_version: "1", outcome, severity, impact_area,
  area: impact_area, title, current_state: `${outcome === "FAIL" ? "Does not meet" : outcome === "PASS" ? "Meets" : "Observed"}: ${title}`,
  recommendation: `Recommendation for ${title.toLowerCase()}.`, confidence: 0.9, source: ["Google Business Profile"],
  sendlo_action, created_at: "2026-10-10T10:00:40+00:00", evidence: { detail, values },
});

export const AUDIT_FINDINGS = [
  finding(1, "RSK_011", "RISK", "PASS", "HIGH", "No verification or ownership action required", "Verified and under owner control"),
  finding(2, "VER_001", "RISK", "OBSERVED", "INFO", "Verification history", "1 verifications recorded; latest: COMPLETED by SMS"),
  finding(3, "ACT_001", "PROFILE", "FAIL", "MEDIUM", "Booking or ordering links for the actions Google supports",
    "No link for the available actions: appointment booking", { actions_without_links: ["appointment booking"] }),
  finding(4, "PST_002", "POSTS", "FAIL", "MEDIUM", "Posted recently", "Last live post was 47 days ago", { days_since_last_post: 47 },
    { key: "POST_SERIES", type: "SENDLO_AVAILABLE", feature: "post_series", label: "Set up a recurring post series" }),
  finding(5, "PER_001", "PERFORMANCE", "OBSERVED", "MEDIUM", "Profile impressions trend", "1200 vs 1714 (-30%)", {
    last_28_days: 1200, previous_28_days: 1714, change_pct: -30, direction: "down",
    current_period: { from: "2026-09-10", to: "2026-10-07" }, previous_period: { from: "2026-08-13", to: "2026-09-09" } }),
  finding(6, "PER_003", "PERFORMANCE", "OBSERVED", "MEDIUM", "Calls trend", "84 vs 84", {
    last_28_days: 84, previous_28_days: 84, change_pct: 0, direction: "flat", current_period: { from: "2026-09-10", to: "2026-10-07" } }),
  finding(7, "PER_011", "PERFORMANCE", "PASS", "MEDIUM", "Phone number gets calls", "84 call clicks in the last 90 days"),
  finding(8, "KWD_001", "LOCAL_RELEVANCE", "OBSERVED", "INFO", "Search terms customers used", "312 search terms reported"),
];

const domain = (d: string, label: string, weight: number, score: number | null) => ({
  domain: d, label, weight, status: score === null ? "INSUFFICIENT_DATA" : "SCORED", score, coverage: score === null ? 0 : 0.9,
  confidence: score === null ? 0 : 0.85, counts: { PASS: 6, PARTIAL: 1, FAIL: 1, UNKNOWN: 0, NA: 0, OBSERVED: 0 },
});
const week = (end: string, v: number | null) => ({ week_start: end, week_end: end, search_impressions: v, maps_impressions: v === null ? null : v * 2,
  calls: v === null ? null : Math.round(v / 10), website_clicks: v === null ? null : Math.round(v / 20), direction_requests: v === null ? null : Math.round(v / 15), bookings: null });

export const AUDIT = {
  id: "aud-e2e", location_id: "loc-1", audit_type: "GMB", status: "PARTIAL", progress_pct: 100, is_terminal: true, failure_reason: null,
  attempt_count: 1, engine_version: "1.1.0", catalog_version: "2026.10.2", created_at: "2026-10-10T10:00:00+00:00",
  started_at: "2026-10-10T10:00:01+00:00", completed_at: "2026-10-10T10:00:40+00:00",
  result: {
    overall_score: 72, overall_band: "GOOD", action_required: false, risk_gate: "NONE", coverage_pct: 91, confidence: 0.8, confidence_label: "HIGH",
    domain_scores: {
      PROFILE: domain("PROFILE", "Profile Health", 20, 88), CATEGORIES: domain("CATEGORIES", "Categories", 10, 90),
      SERVICES: domain("SERVICES", "Service Coverage", 10, 60), REPUTATION: domain("REPUTATION", "Reputation", 20, 80),
      PHOTOS: domain("PHOTOS", "Photos", 10, 55), POSTS: domain("POSTS", "Posts & Content", 10, 30),
      LOCAL_RELEVANCE: domain("LOCAL_RELEVANCE", "Local Relevance", 5, 75), PERFORMANCE: domain("PERFORMANCE", "Performance", 15, 100),
      RISK: { domain: "RISK", label: "Risk & Policy", weight: 0, status: "GATE", gate: "NONE", failed_checks: [] },
    },
    source_status: Object.fromEntries(["PROFILE", "CATEGORIES", "GOOGLE_UPDATED", "ATTRIBUTES", "REVIEWS", "LOCAL_POSTS", "MEDIA", "PERFORMANCE",
      "VERIFICATION", "ACTION_LINKS", "SENDLO_CONFIG"].map((k) => [k, { state: k === "REVIEWS" ? "TRUNCATED" : "OK", reason: null, fetched_at: "2026-10-10T10:00:00+00:00" }])),
    finding_counts: { PASS: 70, PARTIAL: 10, FAIL: 9, UNKNOWN: 2, NA: 30, OBSERVED: 14 },
  },
  business: { name: "Acme Coffee", primary_category: "Coffee shop", locality: "Springfield", early_stage_profile: false },
  analysis: {
    executive_summary: [{ text: "Your profile health score is 72 out of 100.", finding_ids: ["F-004"] }],
    overall_interpretation: { text: "This reflects profile health, not search position.", finding_ids: ["F-004"] },
    strengths: [{ text: "You are verified and in control of the profile.", finding_ids: ["F-001"] }],
    top_priorities: [{ priority: 1, title: "Post again", why_it_matters: "Your last live post was 47 days ago.", recommended_action: "Publish a post every 7 days.", finding_ids: ["F-004"] }],
    opportunities: [], domain_insights: [{ domain: "PERFORMANCE", text: "Impressions were 1200 in the last 28 days, down from 1714.", finding_ids: ["F-005"] }],
    review_themes: [], local_relevance_insights: [], keyword_insights: [{ text: "People search for your coffee by area.", finding_ids: ["F-008"] }],
    thirty_day_plan: [{ week: 1, action: "Publish a post.", finding_ids: ["F-004"] }],
    sendlo_actions: [{ feature: "POST_SERIES", text: "Set up a recurring post series", finding_ids: ["F-004"] }],
  },
  analysis_source: "AI", evidence_available: true, evidence_expires_at: "2099-11-09T10:00:00+00:00", result_expires_at: "2099-11-09T10:00:40+00:00",
  disclaimer: "This audit measures the health and completeness of your Google Business Profile. It does not measure where your business appears in Google Search or Maps.",
  performance: { granularity: "WEEK", data_through: "2026-10-07", history_from: "2025-09-03",
    series: ["search_impressions", "maps_impressions", "calls", "website_clicks", "direction_requests", "bookings"],
    weeks: [week("2026-09-09", 300), week("2026-09-16", null), week("2026-09-23", 280), week("2026-09-30", 260), week("2026-10-07", 250)] },
  search_keywords: { granularity: "MONTH_RANGE",
    current: { months: { from_month: "2026-07", to_month: "2026-09" }, terms_reported: 312, more_terms_not_collected: true,
      top: [{ keyword: "coffee springfield", impressions: 120, below_threshold: false, threshold: null },
        { keyword: "espresso near me", impressions: null, below_threshold: true, threshold: 15 }] },
    previous: { months: { from_month: "2026-04", to_month: "2026-06" }, terms_reported: 280,
      top: [{ keyword: "coffee springfield", impressions: 80, below_threshold: false, threshold: null }] } },
};

/**
 * A GMB-AUDIT-3.2 audit like the 2026-10-11 production Druve run: COMPLETED, the score capped (risk gate HIGH) by
 * a Google phone-number change. The backend put that risk at priority 1 and week 1 (`deterministic: true`), the
 * priorities carry confidence / evidence / who-acts fields, and the overall interpretation was replaced by the
 * template text (`deterministic_sections`).
 */
export const AUDIT32_FINDINGS = [
  finding(1, "RSK_005", "RISK", "FAIL", "HIGH", "Google changed your phone number", "Google updated: phoneNumbers"),
  ...AUDIT_FINDINGS.filter((f) => f.check_id !== "RSK_011"), // same ids as AUDIT; F-001 is now the risk
].map((f) => ({ ...f, audit_id: "aud-e2e-32" }));

export const AUDIT32 = {
  ...AUDIT,
  id: "aud-e2e-32",
  status: "COMPLETED",
  result: { ...AUDIT.result, overall_score: 59, overall_band: "NEEDS_ATTENTION", risk_gate: "HIGH" },
  analysis: {
    ...AUDIT.analysis,
    deterministic_sections: ["overall_interpretation"],
    top_priorities: [
      { priority: 1, title: "Google changed your phone number", why_it_matters: "Google updated: phoneNumbers",
        recommended_action: "Recommendation for google changed your phone number.", finding_ids: ["F-001"], deterministic: true,
        confidence: 1, sendlo_can_assist: false, owner_action_required: true, evidence: ["Google updated: phoneNumbers"] },
      { priority: 2, title: "Post again", why_it_matters: "Your last live post was 47 days ago.", recommended_action: "Publish a post every 7 days.",
        finding_ids: ["F-004"], confidence: 0.9, sendlo_can_assist: true, owner_action_required: false, evidence: ["Last live post was 47 days ago"] },
    ],
    thirty_day_plan: [
      { week: 1, action: "Recommendation for google changed your phone number.", finding_ids: ["F-001"], deterministic: true },
      { week: 1, action: "Publish a post.", finding_ids: ["F-004"] },
    ],
  },
};
