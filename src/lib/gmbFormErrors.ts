import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { ApiError } from "@/services/error";

/**
 * Places a 422's field-level errors (`{field:"body.x", message, type}` — the FastAPI shape, contract
 * §6) onto the matching form inputs. Returns true only if the error had field entries AND every one
 * landed on a real input; otherwise the caller must show the error as a banner instead, so a
 * service-level 422 (`{code:"VALIDATION_ERROR", message}`, no `field`) or a field the form doesn't
 * have is never silently swallowed.
 */
export function applyGmbFieldErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  knownFields: readonly string[],
  fieldMap: Record<string, string> = {},
): boolean {
  if (!(error instanceof ApiError) || error.status !== 422) return false;
  const withField = error.errors.filter((e) => e.field);
  if (withField.length === 0) return false;

  let allPlaced = true;
  for (const e of withField) {
    const key = e.field!.split(".").pop()!;
    const target = fieldMap[key] ?? key;
    if (knownFields.includes(target)) setError(target as Path<T>, { type: "server", message: e.message });
    else allPlaced = false;
  }
  return allPlaced;
}
