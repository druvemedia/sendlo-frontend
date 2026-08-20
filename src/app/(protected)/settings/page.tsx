"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { SettingsLayout } from "@/components/shared/settings-layout";
import { SettingsProfilePanel } from "@/components/settings/settings-profile-panel";
import { SettingsSecurityPanel } from "@/components/settings/settings-security-panel";
import { SettingsAccountsPanel } from "@/components/settings/settings-accounts-panel";
import { SettingsAppearancePanel } from "@/components/settings/settings-appearance-panel";
import { SettingsNotificationsPanel } from "@/components/settings/settings-notifications-panel";

const SECTION_IDS = ["profile", "security", "accounts", "notifications", "appearance"];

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
  const defaultSectionId = requestedTab && SECTION_IDS.includes(requestedTab) ? requestedTab : undefined;

  return (
    <SettingsLayout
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
      ]}
    />
  );
}
