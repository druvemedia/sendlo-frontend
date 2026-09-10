"use client";

import { use } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BusinessForm } from "@/components/reviews/business-form";
import { ConfirmDialog } from "@/components/reviews/confirm-dialog";
import { ReviewErrorState, ReviewLoading } from "@/components/reviews/review-states";
import { reviewErrorMessage } from "@/lib/reviewErrors";
import { useDeleteBusiness, useReviewBusiness } from "@/hooks/review/useReviewBusinesses";

/** O-02 — edit a business + delete (typed-name confirm). */
export default function EditBusinessPage({ params }: { params: Promise<{ businessId: string }> }) {
  const { businessId } = use(params);
  const router = useRouter();
  const query = useReviewBusiness(businessId);
  const del = useDeleteBusiness();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [typed, setTyped] = useState("");

  return (
    <div className="mx-auto max-w-[640px] px-5 py-8 sm:px-7">
      <Link
        href={`/reviews?business=${businessId}`}
        className="mb-1 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" /> Back to workspace
      </Link>
      <h1 className="mt-2 text-[22px] font-semibold tracking-tight">Edit business</h1>

      <div className="mt-6">
        {query.isPending ? (
          <ReviewLoading rows={3} label="Loading business" />
        ) : query.isError ? (
          <ReviewErrorState error={query.error} onRetry={() => query.refetch()} />
        ) : (
          <>
            <BusinessForm mode="edit" business={query.data} onCancelHref={`/reviews?business=${businessId}`} />

            <div className="mt-10 rounded-2xl border border-destructive/20 bg-destructive/5 p-4">
              <h2 className="text-sm font-semibold text-destructive">Delete this business</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Permanently removes the business and everything under it — locations, campaigns, QR codes and
                brand context. Existing QR codes stop working. This can&rsquo;t be undone.
              </p>
              <Button variant="destructive" size="sm" className="mt-3" onClick={() => setConfirmOpen(true)}>
                Delete business
              </Button>
            </div>

            <ConfirmDialog
              open={confirmOpen}
              onOpenChange={(o) => {
                setConfirmOpen(o);
                if (!o) setTyped("");
              }}
              title="Delete this business?"
              description={
                <>
                  Type <span className="font-semibold text-foreground">{query.data.name}</span> to confirm.
                  {del.error ? ` (${reviewErrorMessage(del.error)})` : ""}
                </>
              }
              confirmLabel="Delete business"
              destructive
              loading={del.isPending}
              confirmDisabled={typed.trim() !== query.data.name}
              onConfirm={() =>
                del.mutateAsync(businessId).then(() => {
                  try {
                    window.localStorage.removeItem("review:lastBusinessId");
                  } catch {
                    /* ignore */
                  }
                  router.push("/reviews");
                })
              }
            >
              <div className="pt-1">
                <label htmlFor="rb-delete-confirm" className="sr-only">
                  Type the business name to confirm deletion
                </label>
                <Input
                  id="rb-delete-confirm"
                  autoComplete="off"
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  placeholder={query.data.name}
                />
              </div>
            </ConfirmDialog>
          </>
        )}
      </div>
    </div>
  );
}
