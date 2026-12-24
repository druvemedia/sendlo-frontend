"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { SettingsLayout } from "@/components/shared/settings-layout";
import { SettingsProfilePanel } from "@/components/settings/settings-profile-panel";
import { SettingsSecurityPanel } from "@/components/settings/settings-security-panel";
import { SettingsAccountsPanel } from "@/components/settings/settings-accounts-panel";
import { SettingsAppearancePanel } from "@/components/settings/settings-appearance-panel";
import { SettingsNotificationsPanel } from "@/components/settings/settings-notifications-panel";
import { SettingsDeleteAccountPanel } from "@/components/settings/settings-delete-account-panel";
import { useDeletionInfo } from "@/hooks/auth/useAccountDeletion";

const SECTION_IDS = ["profile", "security", "accounts", "notifications", "appearance", "delete-account"];

export default function SettingsPage() {
  return (
    <Suspense>
      <SettingsPageInner />
    </Suspense>
  );
}

function SettingsPageInner() {
  const searchParams = useSearchParams();
  const requestedTab = searchParams.get("tab");
  // Account deletion is offered only while the backend serves its wording (a 404 means the feature is off: the
  // entry point is hidden, with no error).
  const deletion = useDeletionInfo();
  const sectionIds = deletion.isSuccess ? SECTION_IDS : SECTION_IDS.filter((id) => id !== "delete-account");
  const defaultSectionId = requestedTab && sectionIds.includes(requestedTab) ? requestedTab : undefined;

  return (
    <SettingsLayout
      // Another `?tab=` link (e.g. from a notification) opens its tab even when Settings is already open. A
      // `?tab=delete-account` link can only do so once `info` has loaded; no other open tab is reset when it does.
      key={requestedTab === "delete-account" && !deletion.isSuccess ? "base" : (requestedTab ?? "base")}
      crumb="Account / Settings"
      title="Settings"
      description="Manage your account, security, and connected channels."
      defaultSectionId={defaultSectionId}
      sections={[
        { id: "profile", label: "Profile", content: <SettingsProfilePanel /> },
        { id: "security", label: "Security", content: <SettingsSecurityPanel /> },
        { id: "accounts", label: "Connected Accounts", content: <SettingsAccountsPanel /> },
        { id: "notifications", label: "Notifications", content: <SettingsNotificationsPanel /> },
        { id: "appearance", label: "Appearance", content: <SettingsAppearancePanel /> },
        ...(deletion.isSuccess
          ? [{ id: "delete-account", label: "Delete account", content: <SettingsDeleteAccountPanel /> }]
          : []),
      ]}
    />
  );
}
