"use client";

import Link from "next/link";
import { ArrowLeft, Loader2 } from "lucide-react";
import { AutoReplyForm } from "@/components/instagram/auto-replies/auto-reply-form";
import { useSelectedInstagramAccount } from "@/hooks/instagram/useSelectedInstagramAccount";
import { env } from "@/config/env";

// Dev-only escape hatch so this form (incl. the template picker) can be clicked through without
// real Instagram OAuth. Never active in a production build — see src/config/env.ts.
const devFakeAccountId = process.env.NODE_ENV !== "production" ? env.devFakeInstagramAccountId : undefined;

export default function NewAutoReplyPage() {
  const { account, isLoading } = useSelectedInstagramAccount();
  const effectiveAccountId = account?.id ?? devFakeAccountId;
  const usingDevFakeAccount = !account && Boolean(devFakeAccountId);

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
        {usingDevFakeAccount && (
          <p className="mb-4 rounded-xl border border-dashed border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-400">
            Dev mode: no Instagram account is connected — using the fake account id from
            NEXT_PUBLIC_DEV_FAKE_IG_ACCOUNT_ID so you can click through this form. Submitting will fail
            unless that id matches a real account seeded on your local backend.
          </p>
        )}
        {isLoading ? (
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        ) : !effectiveAccountId ? (
          <p className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
            Connect Instagram first to create an Auto Reply.
          </p>
        ) : (
          <AutoReplyForm mode="create" instagramAccountId={effectiveAccountId} />
        )}
      </div>
    </div>
  );
}
