/**
 * Client-side mirrors of the backend's actual constraints
 * (sendlo_shared/validators/password.py) — nothing stricter, nothing looser. The server remains
 * the authority; always still handle its 422 response. See docs/frontend-handbook/12-forms.md.
 */
export const PASSWORD_RULES = [
  { key: "length", label: "At least 8 characters", test: (p: string) => p.length >= 8 },
  { key: "letter", label: "At least one letter", test: (p: string) => /[a-zA-Z]/.test(p) },
  { key: "digit", label: "At least one digit", test: (p: string) => /[0-9]/.test(p) },
] as const;

export function passwordErrors(password: string): string[] {
  return PASSWORD_RULES.filter((rule) => !rule.test(password)).map((rule) => rule.label);
}

/** 7–15 digits, free-form — full E.164 validity is left to the backend's own 422. */
export function isPlausiblePhone(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15;
}

/**
 * Same heuristic auth-service itself uses to route `/login`'s single `identifier` field
 * ("@" present → email, else phone) — reused client-side so register's identifier field can stay
 * a single input while still populating the two distinct `email`/`phone` keys `/register/start`
 * actually requires. See docs/frontend-integration/01-authentication.md §3.
 */
export function isEmailLike(value: string): boolean {
  return value.includes("@");
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Real-time identifier validity, format-detected from the same heuristic as isEmailLike. */
export function identifierError(value: string): string | undefined {
  if (!value) return undefined;
  if (isEmailLike(value)) {
    return EMAIL_RE.test(value) ? undefined : "Invalid email";
  }
  return isPlausiblePhone(value) ? undefined : "Phone number too short";
}

/**
 * A purely cosmetic 0–4 strength score for the meter's Weak/Good/Strong/Excellent label —
 * rewards length/variety beyond the 3 rules the backend actually enforces (PASSWORD_RULES
 * above). Never used to block submission; a password meeting only the minimum still passes.
 */
export function passwordScore(password: string): number {
  if (!password) return 0;
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/[0-9]/.test(password)) score += 1;
  if (/[^a-zA-Z0-9]/.test(password)) score += 1;
  return Math.min(score, 4);
}

export const STRENGTH_LABELS = ["Weak", "Weak", "Good", "Strong", "Excellent"] as const;
export const STRENGTH_COLORS = [
  "var(--destructive)",
  "var(--destructive)",
  "var(--warning)",
  "var(--primary)",
  "var(--success)",
] as const;
