import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/features/auth/components/forgot-password-form";

export const metadata: Metadata = { title: "Forgot password — Sendlo" };

export default function ForgotPasswordPage() {
  return <ForgotPasswordForm />;
}
