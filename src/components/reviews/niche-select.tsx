"use client";

import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/shared/error-banner";
import { reviewErrorMessage } from "@/lib/reviewErrors";
import { useReviewCatalog } from "@/hooks/review/useReviewCatalog";

const SELECT_CLASS =
  "h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-input/30";

/**
 * GAP-5 — real niche picker, replacing the free-form niche-ID text input.
 * Backed by `GET /review/catalog` (active niches only — inactive ones
 * shouldn't be newly selectable). Ids passed to `onChange` are exactly
 * `Niche.id`, unmodified — the same id `BusinessUpdateInput.niche_id`
 * already accepts (checkpoint §9); no translation happens here.
 *
 * FRONTEND-7 §14 compatibility decision: if `value` is already set to a
 * niche id that ISN'T in the (active-only) catalog response — e.g. it was
 * set before this picker existed, or the niche was since deactivated — that
 * value is kept selected via a synthetic option rather than silently
 * cleared or swapped to the first catalog entry. Saving the form without
 * touching this field therefore round-trips the existing value unchanged;
 * it only changes if the owner explicitly picks something else.
 */
export function NicheSelect({
  id,
  value,
  onChange,
  invalid,
}: {
  id: string;
  value: string | undefined;
  onChange: (nicheId: string | undefined) => void;
  invalid?: boolean;
}) {
  const catalog = useReviewCatalog();

  if (catalog.isPending) {
    return (
      <select id={id} disabled className={SELECT_CLASS} aria-busy="true">
        <option>Loading niches…</option>
      </select>
    );
  }

  if (catalog.isError) {
    return (
      <div className="space-y-2">
        <select id={id} disabled className={SELECT_CLASS}>
          <option>Couldn&rsquo;t load niches</option>
        </select>
        <ErrorBanner message={reviewErrorMessage(catalog.error)} />
        <Button type="button" size="sm" variant="outline" onClick={() => catalog.refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  const niches = catalog.data.niches;
  const knownValue = value && niches.some((n) => n.id === value);

  if (niches.length === 0 && !value) {
    return (
      <select id={id} disabled className={SELECT_CLASS}>
        <option>No niches available yet</option>
      </select>
    );
  }

  return (
    <select
      id={id}
      className={SELECT_CLASS}
      value={value ?? ""}
      aria-invalid={invalid}
      onChange={(e) => onChange(e.target.value || undefined)}
    >
      <option value="">No niche selected</option>
      {value && !knownValue && (
        <option value={value}>Current niche (not in catalog) — {value}</option>
      )}
      {niches.map((n) => (
        <option key={n.id} value={n.id}>
          {n.name}
        </option>
      ))}
    </select>
  );
}
