import type { Metadata } from "next";
import { SetPasswordForm } from "@/features/auth/components/set-password-form";

export const metadata: Metadata = { title: "Set your password — Sendlo" };

export default function SetPasswordPage() {
  return <SetPasswordForm />;
}
