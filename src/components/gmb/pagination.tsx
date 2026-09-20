import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

/** Page controls derived from `metadata.total` / `page_size` — the API has no `has_next`. */
export function Pagination({
  label,
  noun,
  page,
  pageSize,
  total,
  hrefForPage,
  fetching,
}: {
  label: string;
  noun: string;
  page: number;
  pageSize: number;
  total: number;
  hrefForPage: (page: number) => string;
  fetching: boolean;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const linkCls = "inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1.5 text-xs hover:bg-secondary";
  const disabledCls = "inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1.5 text-xs opacity-50";
  return (
    <nav aria-label={label} className="flex items-center justify-between gap-3" aria-busy={fetching}>
      {page > 1 ? (
        <Link href={hrefForPage(page - 1)} className={linkCls}>
          <ChevronLeft className="size-3.5" aria-hidden="true" /> Previous
        </Link>
      ) : (
        <span aria-disabled="true" className={disabledCls}>
          <ChevronLeft className="size-3.5" aria-hidden="true" /> Previous
        </span>
      )}
      <span className="text-xs text-muted-foreground">
        Page {page} of {pages} · {total} {noun}
        {total === 1 ? "" : "s"}
      </span>
      {page < pages ? (
        <Link href={hrefForPage(page + 1)} className={linkCls}>
          Next <ChevronRight className="size-3.5" aria-hidden="true" />
        </Link>
      ) : (
        <span aria-disabled="true" className={disabledCls}>
          Next <ChevronRight className="size-3.5" aria-hidden="true" />
        </span>
      )}
    </nav>
  );
}
