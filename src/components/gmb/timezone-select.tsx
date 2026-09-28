"use client";

import { useMemo, useState } from "react";
import { MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { browserTimeZone, listIanaTimeZones, timezoneLabel } from "@/lib/gmbTimezone";

export interface GmbTimezoneSelectProps {
  /** The IANA zone name currently selected, or `null` for "none chosen yet" — safe to pass a `null`/
   * empty backend `time_zone` straight through. */
  value: string | null | undefined;
  onChange: (zone: string) => void;
  id?: string;
  disabled?: boolean;
  placeholder?: string;
  /** Accessible name for the control — callers should pass something specific ("Business timezone",
   * "Schedule timezone", …) since more than one of these can appear on a page. */
  ariaLabel?: string;
  className?: string;
  /** Show a "Use my timezone" convenience button. Off by default — a caller opts in only where an
   * explicit, one-off suggestion makes sense; it NEVER fires on its own and never overwrites `value`
   * except through this same explicit click. */
  showBrowserSuggestion?: boolean;
}

/**
 * Reusable IANA timezone field — foundation for the GMB-10H-3 one-time schedule dialog and GMB-10H-4
 * recurring-series form (this phase wires up neither). Backend is authoritative for what a zone means
 * for scheduling; this component only lets the owner PICK one from the real IANA set and displays
 * whatever is already selected — no offset/DST math happens here (see `src/lib/gmbTimezone.ts`'s own
 * header for the full reasoning).
 */
export function GmbTimezoneSelect({
  value,
  onChange,
  id,
  disabled,
  placeholder = "Select a timezone",
  ariaLabel = "Timezone",
  className,
  showBrowserSuggestion = false,
}: GmbTimezoneSelectProps) {
  const zones = useMemo(() => listIanaTimeZones(), []);
  const [suggestion] = useState(() => (showBrowserSuggestion ? browserTimeZone() : null));

  return (
    <div className="space-y-1.5">
      <Combobox
        id={id}
        items={zones}
        value={value ?? null}
        onChange={onChange}
        getKey={(zone) => zone}
        getLabel={timezoneLabel}
        placeholder={placeholder}
        searchPlaceholder="Search timezones"
        emptyMessage="No matching timezone."
        ariaLabel={ariaLabel}
        disabled={disabled}
        className={className}
      />
      {suggestion && suggestion !== value && (
        <p className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
          <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
          Your device reports <span className="font-medium text-foreground">{timezoneLabel(suggestion)}</span>.
          <Button type="button" variant="link" size="xs" className="h-auto p-0" onClick={() => onChange(suggestion)}>
            Use this
          </Button>
        </p>
      )}
    </div>
  );
}
