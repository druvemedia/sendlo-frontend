/**
 * Sendlo signs people in with Indian mobile numbers only. This is the one place the website decides what counts as
 * one; the backend normalises and has the final say.
 */

const NOT_INDIAN = "Only Indian (+91) mobile numbers are supported";
const INVALID = "Enter a valid 10-digit Indian mobile number";

/** Drops a typed, pasted or autofilled Indian country code: the field already shows +91. */
export function withoutCountryCode(value: string): string {
  const international = value.match(/^\s*(?:\+|00)\s*91[\s-]*/);
  if (international) return value.slice(international[0].length);
  // "919876543210": twelve digits can only be 91 plus the number; a 10-digit number may itself start with 91.
  return /^91\d{10}$/.test(value.replace(/[\s-]/g, "")) ? value.replace(/^\s*9[\s-]*1[\s-]*/, "") : value;
}

/** The number as E.164 (`+91XXXXXXXXXX`, what the API receives), or what is wrong with it. */
export function checkIndianMobile(value: string): { e164: string; error?: never } | { e164?: never; error: string } {
  const national = withoutCountryCode(value).trim();
  if (!national) return { error: "Enter your mobile number" };
  if (/^(?:\+|00)/.test(national)) return { error: NOT_INDIAN };
  if (!/^[\d\s().-]+$/.test(national)) return { error: INVALID };
  const digits = national.replace(/\D/g, "").replace(/^0/, "");
  return /^[6-9]\d{9}$/.test(digits) ? { e164: `+91${digits}` } : { error: INVALID };
}

/** "+919876543210" → "+91 98765 43210". Anything else (an older account's foreign number) is shown as it is. */
export function formatPhone(value: string): string {
  return value.replace(/^\+91(\d{5})(\d{5})$/, "+91 $1 $2");
}
