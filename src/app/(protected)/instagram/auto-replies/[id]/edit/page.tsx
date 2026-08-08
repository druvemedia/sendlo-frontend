"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Loader2 } from "lucide-react";
import { AutoReplyForm } from "@/components/instagram/auto-replies/auto-reply-form";
import { useAutomations } from "@/hooks/automation/useAutomations";

export default function EditAutoReplyPage() {
  const params = useParams<{ id: string }>();
  const { data: automations, isLoading } = useAutomations();
  const automation = automations?.find((a) => a.id === params.id);

  return (
    <div className="mx-auto max-w-[1180px] px-5 py-8 sm:px-7">
      <Link
        href="/instagram?section=autoreplies"
        className="mb-1 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Auto Replies
      </Link>
      <h1 className="mt-2 text-[22px] font-semibold tracking-tight">Edit Auto Reply</h1>
      <p className="mt-1 text-sm text-muted-foreground">Update when this rule fires and what it sends.</p>

      <div className="mt-6">
        {isLoading ? (
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        ) : !automation ? (
          <p className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
            This Auto Reply no longer exists.
          </p>
        ) : (
          <AutoReplyForm mode="edit" instagramAccountId={automation.instagram_account_id} automation={automation} />
        )}
      </div>
    </div>
  );
}
