import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import type { ApiError } from "@/services/error";

/** Maps server `errors[].field` (a dotted path like "body.email") onto RHF field errors. */
export function applyApiFieldErrors<T extends FieldValues>(
  error: ApiError,
  setError: UseFormSetError<T>,
  fieldMap: Record<string, Path<T>> = {}
) {
  for (const e of error.errors) {
    if (!e.field) continue;
    const key = e.field.split(".").pop()!;
    const target = (fieldMap[key] ?? key) as Path<T>;
    setError(target, { type: "server", message: e.message });
  }
}
