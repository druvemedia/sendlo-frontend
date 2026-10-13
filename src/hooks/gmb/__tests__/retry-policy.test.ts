import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * Source-level guard for the GMB "never retry automatically" rule.
 *
 * The app-wide QueryClient (`src/providers/QueryProvider.tsx`) ships `retry: 1` for queries, and
 * TanStack's `fetchQuery` / `prefetchQuery` only fall back to `retry: false` when the client's own default
 * is undefined — so an OMITTED `retry` on any GMB call silently becomes a second request. Every call must
 * therefore state `retry: false` itself, at the top level of its own options object.
 *
 * GMB-RECOVERY-1 changed this on purpose: exactly two READ queries may instead name their transient-only
 * policy from `src/lib/gmbReadRetry.ts` (`ALLOWED_RETRY_POLICIES`, keyed by file — never a mutation, never
 * another file, never a number/`true`). Any further exception has to change this test on purpose, in review.
 */

const CALLS = ["useQuery", "useSuspenseQuery", "useInfiniteQuery", "useMutation", "fetchQuery", "prefetchQuery", "ensureQueryData"];
const CALL_RE = new RegExp(`\\b(${CALLS.join("|")})\\s*(?:<[^()]*>)?\\s*\\(`, "g");

/** The text of an options object with everything nested inside it (objects, calls, arrays) removed. */
function topLevelOf(source: string, open: number): { text: string; end: number } {
  let depth = 0;
  let text = "";
  for (let i = open; i < source.length; i++) {
    const c = source[i];
    const next = source[i + 1];
    if (c === "/" && next === "/") {
      while (i < source.length && source[i] !== "\n") i++;
      continue;
    }
    if (c === "/" && next === "*") {
      i = source.indexOf("*/", i + 2) + 1;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      const quote = c;
      i++;
      while (i < source.length && source[i] !== quote) i += source[i] === "\\" ? 2 : 1;
      continue;
    }
    if (c === "(" || c === "{" || c === "[") {
      depth++;
      continue;
    }
    if (c === ")" || c === "}" || c === "]") {
      depth--;
      if (depth === 0) return { text, end: i };
      continue;
    }
    // depth 1 = inside the call's `(`; depth 2 = the top level of its `{ ... }` options object.
    if (depth === 2) text += c;
  }
  return { text, end: source.length };
}

interface CallSite {
  fn: string;
  line: number;
  hasRetryFalse: boolean;
  /** The identifier given as the call's own top-level `retry:`, if it is one (e.g. `retryX`), else null. */
  retryPolicy: string | null;
}

/** The only GMB calls allowed a retry other than `false`: these files' `useQuery`, with exactly this policy. */
const ALLOWED_RETRY_POLICIES: Record<string, string> = {
  "src/hooks/gmb/useGmbAccounts.ts": "retryTransientGmbAccountsRead",
  "src/hooks/gmb/useGmbLocations.ts": "retryTransientGmbLocationsRead",
};

/** Blanks out comments (keeping newlines, so line numbers stay right) — prose that mentions `useQuery(` is not a call. */
function withoutComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/(^|[^:"'`])\/\/[^\n]*/g, (m, lead: string) => lead + " ".repeat(m.length - lead.length));
}

function findCalls(raw: string): CallSite[] {
  const source = withoutComments(raw);
  const sites: CallSite[] = [];
  for (const match of source.matchAll(CALL_RE)) {
    const open = (match.index ?? 0) + match[0].length - 1;
    const { text } = topLevelOf(source, open);
    sites.push({
      fn: match[1],
      line: source.slice(0, match.index).split("\n").length,
      hasRetryFalse: /(^|[\s,{])retry\s*:\s*false\b/.test(text),
      retryPolicy: /(^|[\s,{])retry\s*:\s*([A-Za-z_$][\w$]*)\s*(,|$)/.exec(text)?.[2] ?? null,
    });
  }
  return sites;
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (name === "__tests__") return [];
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

describe("GMB retry policy (source guard)", () => {
  it("the scanner itself: flags an omitted retry, accepts an explicit false, ignores a nested one", () => {
    expect(findCalls("useQuery({ queryKey: k, queryFn: f })").map((c) => c.hasRetryFalse)).toEqual([false]);
    expect(findCalls("useMutation({ mutationFn: f, retry: false })").map((c) => c.hasRetryFalse)).toEqual([true]);
    expect(findCalls("qc.fetchQuery({ queryKey: k, queryFn: f, staleTime: 0 })").map((c) => c.hasRetryFalse)).toEqual([false]);
    expect(findCalls("qc.fetchQuery({ queryKey: k, queryFn: f, staleTime: 0, retry: false })").map((c) => c.hasRetryFalse)).toEqual([true]);
    // `retry: false` buried in a nested object is not the call's own option.
    expect(findCalls("useQuery({ queryKey: k, meta: { retry: false } })").map((c) => c.hasRetryFalse)).toEqual([false]);
    // `retry: 1`, `retry: true` and a variable are all rejected.
    expect(findCalls("useQuery({ retry: 1 })").map((c) => c.hasRetryFalse)).toEqual([false]);
    expect(findCalls("useMutation({ retry: opts.retry })").map((c) => c.hasRetryFalse)).toEqual([false]);
    // Generics and comments containing the words are handled.
    expect(findCalls("useQuery<Foo[], Error>({ queryFn: f, retry: false }) // useQuery({})").map((c) => c.hasRetryFalse)).toEqual([true]);
    // A named policy is captured; `opts.retry`, `false`, `true` and numbers are not policy names.
    expect(findCalls("useQuery({ queryFn: f, retry: retryX, retryDelay: d })").map((c) => c.retryPolicy)).toEqual(["retryX"]);
    expect(findCalls("useMutation({ retry: opts.retry })").map((c) => c.retryPolicy)).toEqual([null]);
    expect(findCalls("useQuery({ retry: 1 })").map((c) => c.retryPolicy)).toEqual([null]);
  });

  it("allows a named retry policy only on its own file's useQuery (never a mutation or another file)", () => {
    const allowed = (file: string, site: CallSite) =>
      site.fn === "useQuery" && site.retryPolicy !== null && ALLOWED_RETRY_POLICIES[file] === site.retryPolicy;
    const [query] = findCalls("useQuery({ retry: retryTransientGmbAccountsRead })");
    const [mutation] = findCalls("useMutation({ retry: retryTransientGmbAccountsRead })");
    const [other] = findCalls("useQuery({ retry: retryTransientGmbLocationsRead })");
    expect(allowed("src/hooks/gmb/useGmbAccounts.ts", query)).toBe(true);
    expect(allowed("src/hooks/gmb/useGmbAccounts.ts", mutation)).toBe(false);
    expect(allowed("src/hooks/gmb/useGmbAccounts.ts", other)).toBe(false);
    expect(allowed("src/hooks/gmb/useGmbPosts.ts", query)).toBe(false);
  });

  it("every GMB useQuery / useMutation / fetchQuery states `retry: false` explicitly (except the two allowed reads)", () => {
    const roots = ["src/hooks/gmb", "src/components/gmb", "src/app/gmb", "src/app/(protected)/gmb"].map((p) => join(process.cwd(), p));
    const offenders: string[] = [];
    const allowedSeen: string[] = [];
    let total = 0;
    for (const root of roots) {
      let files: string[] = [];
      try {
        files = sourceFiles(root);
      } catch {
        continue; // a root that does not exist has nothing to check
      }
      for (const file of files) {
        const rel = file.replace(process.cwd() + "/", "");
        for (const site of findCalls(readFileSync(file, "utf8"))) {
          total++;
          if (site.hasRetryFalse) continue;
          if (site.fn === "useQuery" && site.retryPolicy !== null && ALLOWED_RETRY_POLICIES[rel] === site.retryPolicy) {
            allowedSeen.push(rel);
            continue;
          }
          offenders.push(`${rel}:${site.line} ${site.fn}(…) has no explicit \`retry: false\``);
        }
      }
    }
    // Guards the guard: the scan must actually be finding the hooks (22 call sites at the time of writing).
    expect(total).toBeGreaterThanOrEqual(20);
    expect(offenders).toEqual([]);
    // Exactly the two approved reads use a retry policy — no more, no fewer.
    expect(allowedSeen.sort()).toEqual(Object.keys(ALLOWED_RETRY_POLICIES).sort());
  });
});
