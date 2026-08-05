"use client";

import { useState } from "react";
import type { DateRange } from "react-day-picker";
import { CalendarIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatDate } from "@/lib/format";

// Optionally controlled — pass `value`/`onChange` to have a parent read and
// filter by the selected range (e.g. Analytics); omit both to keep the
// previous uncontrolled behavior.
export function DateRangePicker({
  value,
  onChange,
}: {
  value?: DateRange;
  onChange?: (range: DateRange | undefined) => void;
} = {}) {
  const [internalRange, setInternalRange] = useState<DateRange | undefined>({
    from: new Date(Date.now() - 29 * 86400000),
    to: new Date(),
  });
  const range = value ?? internalRange;
  const setRange = onChange ?? setInternalRange;

  return (
    <Popover>
      <PopoverTrigger render={<Button variant="outline" size="sm" />}>
        <CalendarIcon className="size-3.5" />
        {range?.from ? (
          range.to ? (
            <>
              {formatDate(range.from)} – {formatDate(range.to)}
            </>
          ) : (
            formatDate(range.from)
          )
        ) : (
          "Pick a date range"
        )}
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="end">
        <Calendar mode="range" selected={range} onSelect={setRange} numberOfMonths={2} defaultMonth={range?.from} />
      </PopoverContent>
    </Popover>
  );
}
