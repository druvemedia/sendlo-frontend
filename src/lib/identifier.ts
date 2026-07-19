import type { IdentifierChannel } from "@/types/auth";

// Auto-detects email vs. phone from a single input so registration doesn't
// need an explicit channel toggle — any letter means it's an email (a real
// phone number is digits/spaces/punctuation only), otherwise it's a phone.
export function detectIdentifierChannel(value: string): IdentifierChannel {
  return /[a-zA-Z]/.test(value) ? "email" : "phone";
}
