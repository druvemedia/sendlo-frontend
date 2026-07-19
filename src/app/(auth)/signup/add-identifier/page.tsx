import type { Metadata } from "next";
import { AddIdentifierForm } from "@/features/auth/components/add-identifier-form";

export const metadata: Metadata = { title: "Add your details — Sendlo" };

export default function AddIdentifierPage() {
  return <AddIdentifierForm />;
}
