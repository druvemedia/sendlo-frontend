import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { BusinessForm } from "@/components/reviews/business-form";

/** O-02 — create a business. */
export default function NewBusinessPage() {
  return (
    <div className="mx-auto max-w-[640px] px-5 py-8 sm:px-7">
      <Link
        href="/reviews"
        className="mb-1 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" /> Reviews
      </Link>
      <h1 className="mt-2 text-[22px] font-semibold tracking-tight">New business</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        A business holds your locations, campaigns, QR codes and brand context.
      </p>
      <div className="mt-6">
        <BusinessForm mode="create" onCancelHref="/reviews" />
      </div>
    </div>
  );
}
