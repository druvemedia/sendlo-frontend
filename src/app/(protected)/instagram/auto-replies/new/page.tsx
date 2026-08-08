"use client";

import Link from "next/link";
import { ArrowLeft, Loader2 } from "lucide-react";
import { AutoReplyForm } from "@/components/instagram/auto-replies/auto-reply-form";
import { useSelectedInstagramAccount } from "@/hooks/instagram/useSelectedInstagramAccount";

export default function NewAutoReplyPage() {
  const { account, isLoading } = useSelectedInstagramAccount();

  return (
    <div className="mx-auto max-w-[1180px] px-5 py-8 sm:px-7">
      <Link
        href="/instagram?section=autoreplies"
        className="mb-1 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Auto Replies
      </Link>
      <h1 className="mt-2 text-[22px] font-semibold tracking-tight">Create Auto Reply</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Set up a rule that replies automatically when someone comments.
      </p>

      <div className="mt-6">
        {isLoading ? (
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        ) : !account ? (
          <p className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
            Connect Instagram first to create an Auto Reply.
          </p>
        ) : (
          <AutoReplyForm mode="create" instagramAccountId={account.id} />
        )}
      </div>
    </div>
  );
}
