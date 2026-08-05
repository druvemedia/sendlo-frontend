"use client";

import { Suspense } from "react";
import { Camera, Loader2, Plus } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { QueryErrorState } from "@/components/shared/query-error-state";
import { useConnectInstagram, useInstagramAccounts } from "@/hooks/instagram/useInstagramAccounts";
import { useInstagramOAuthRedirectResult } from "@/hooks/instagram/useInstagramOAuthRedirectResult";
import { InstagramAccountCard } from "@/features/instagram/components/instagram-account-card";

// This page doubles as the landing target for the backend's post-OAuth
// redirect (?instagram=connected|denied|...) — see
// useInstagramOAuthRedirectResult for why that redirect has to be
// backend-driven rather than handled by the standalone /instagram/callback
// page. useSearchParams needs a Suspense boundary in the App Router.
export default function InstagramAccountsPage() {
  return (
    <Suspense>
      <InstagramAccountsPageContent />
    </Suspense>
  );
}

function InstagramAccountsPageContent() {
  useInstagramOAuthRedirectResult();
  const { data: accounts, isLoading, isError, error, refetch } = useInstagramAccounts();
  const connect = useConnectInstagram();

  function handleConnect() {
    connect.mutate(undefined, {
      onSuccess: ({ authorization_url }) => {
        window.location.href = authorization_url;
      },
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Instagram Accounts"
        description="Connect and manage the accounts your automations run on."
        actions={
          <Button onClick={handleConnect} disabled={connect.isPending}>
            {connect.isPending ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
            Add Instagram account
          </Button>
        }
      />

      {isLoading && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-44 rounded-lg" />
          ))}
        </div>
      )}

      {isError && <QueryErrorState error={error} onRetry={() => refetch()} />}

      {!isLoading && !isError && accounts?.length === 0 && (
        <EmptyState
          icon={Camera}
          title="No Instagram accounts connected"
          description="Connect an Instagram Professional account to start creating automations."
          action={
            <Button onClick={handleConnect} disabled={connect.isPending}>
              {connect.isPending ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
              Connect Instagram
            </Button>
          }
        />
      )}

      {!isLoading && accounts && accounts.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {accounts.map((account) => (
            <InstagramAccountCard key={account.id} account={account} />
          ))}
        </div>
      )}
    </div>
  );
}
