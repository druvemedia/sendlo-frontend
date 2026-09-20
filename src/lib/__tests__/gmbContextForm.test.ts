import { describe, it, expect } from "vitest";
import { buildContextUpdate, contextToFormValues, linesToList } from "@/lib/gmbContextForm";
import { makeContext } from "@/test/gmb-test-utils";

describe("contextToFormValues", () => {
  it("null context (nothing saved) → a fully empty form, language included (no invented 'en')", () => {
    expect(Object.values(contextToFormValues(null)).every((v) => v === "")).toBe(true);
  });

  it("populates every field; arrays become one entry per line", () => {
    const v = contextToFormValues(makeContext());
    expect(v.business_name).toBe("Acme Coffee");
    expect(v.language).toBe("en");
    expect(v.forbidden_topics).toBe("politics\npricing");
    expect(v.preferred_phrases).toBe("Thanks for stopping by");
  });

  it("null fields render as empty strings", () => {
    const v = contextToFormValues(makeContext({ category: null, forbidden_topics: null }));
    expect(v.category).toBe("");
    expect(v.forbidden_topics).toBe("");
  });
});

describe("buildContextUpdate — partial merge (omit = unchanged, null = clear)", () => {
  const base = makeContext();

  it("nothing changed → {} (callers must not send it)", () => {
    expect(buildContextUpdate(contextToFormValues(base), base)).toEqual({});
  });

  it("sends ONLY the changed field; every untouched key is absent, not null", () => {
    const values = { ...contextToFormValues(base), business_name: "Acme Roasters" };
    const out = buildContextUpdate(values, base);
    expect(out).toEqual({ business_name: "Acme Roasters" });
    expect(Object.keys(out)).toEqual(["business_name"]);
  });

  it("an emptied field is an explicit null (clear), and the key is present", () => {
    const out = buildContextUpdate({ ...contextToFormValues(base), category: "   " }, base);
    expect(out).toEqual({ category: null });
    expect("category" in out).toBe(true);
    expect(JSON.parse(JSON.stringify(out))).toEqual({ category: null });
  });

  it("list fields: edited → array of trimmed non-empty lines; emptied → null", () => {
    const edited = buildContextUpdate(
      { ...contextToFormValues(base), forbidden_topics: " politics \n\nreligion\n" },
      base,
    );
    expect(edited).toEqual({ forbidden_topics: ["politics", "religion"] });
    const cleared = buildContextUpdate({ ...contextToFormValues(base), preferred_phrases: "" }, base);
    expect(cleared).toEqual({ preferred_phrases: null });
  });

  it("list order matters and is preserved", () => {
    const out = buildContextUpdate({ ...contextToFormValues(base), forbidden_topics: "pricing\npolitics" }, base);
    expect(out).toEqual({ forbidden_topics: ["pricing", "politics"] });
  });

  it("does not send whitespace-only changes for an already-empty field", () => {
    const empty = makeContext({ sign_off: null, forbidden_topics: null });
    const out = buildContextUpdate({ ...contextToFormValues(empty), sign_off: "  ", forbidden_topics: "\n" }, empty);
    expect(out).toEqual({});
  });

  it("an empty list on the server and an empty box are the same (no spurious null)", () => {
    const b = makeContext({ forbidden_topics: [] });
    expect(buildContextUpdate(contextToFormValues(b), b)).toEqual({});
  });

  it("language: existing 'fr' cleared → explicit null (never silently omitted)", () => {
    const fr = makeContext({ language: "fr" });
    const out = buildContextUpdate({ ...contextToFormValues(fr), language: "" }, fr);
    expect(out).toEqual({ language: null });
    expect("language" in out).toBe(true);
    expect(JSON.parse(JSON.stringify(out))).toEqual({ language: null });
    expect(buildContextUpdate({ ...contextToFormValues(fr), language: "   " }, fr)).toEqual({ language: null });
  });

  it("language: existing 'fr' untouched → omitted", () => {
    const fr = makeContext({ language: "fr" });
    const out = buildContextUpdate(contextToFormValues(fr), fr);
    expect(out).toEqual({});
    expect("language" in out).toBe(false);
  });

  it("language: existing 'fr' changed to 'de' → the string", () => {
    const fr = makeContext({ language: "fr" });
    expect(buildContextUpdate({ ...contextToFormValues(fr), language: "de" }, fr)).toEqual({ language: "de" });
  });

  it("language: no saved context and an empty box → omitted (nothing to clear)", () => {
    const out = buildContextUpdate({ ...contextToFormValues(null), sign_off: "x" }, null);
    expect("language" in out).toBe(false);
  });

  it("no saved context: only fields the user filled in are sent — nothing invented", () => {
    const out = buildContextUpdate({ ...contextToFormValues(null), sign_off: "Cheers" }, null);
    expect(out).toEqual({ sign_off: "Cheers" });
  });

  it("no saved context and an untouched form → {}", () => {
    expect(buildContextUpdate(contextToFormValues(null), null)).toEqual({});
  });
});

describe("linesToList", () => {
  it("splits, trims and drops blanks", () => {
    expect(linesToList("a\n b \n\n\nc")).toEqual(["a", "b", "c"]);
  });
});
