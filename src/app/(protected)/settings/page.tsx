"use client";

import { SettingsLayout } from "@/components/shared/settings-layout";
import { SettingsProfilePanel } from "@/components/settings/settings-profile-panel";
import { SettingsSecurityPanel } from "@/components/settings/settings-security-panel";
import { SettingsAccountsPanel } from "@/components/settings/settings-accounts-panel";
import { SettingsAppearancePanel } from "@/components/settings/settings-appearance-panel";

export default function SettingsPage() {
  return (
    <SettingsLayout
      crumb="Account / Settings"
      title="Settings"
      description="Manage your account, security, and connected channels."
      sections={[
        { id: "profile", label: "Profile", content: <SettingsProfilePanel /> },
        { id: "security", label: "Security", content: <SettingsSecurityPanel /> },
        { id: "accounts", label: "Connected Accounts", content: <SettingsAccountsPanel /> },
        { id: "appearance", label: "Appearance", content: <SettingsAppearancePanel /> },
      ]}
    />
  );
}
