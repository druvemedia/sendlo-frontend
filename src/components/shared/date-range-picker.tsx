"use client";

import { useState } from "react";
import type { DateRange } from "react-day-picker";
import { CalendarIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatDate } from "@/lib/format";

export function DateRangePicker() {
  const [range, setRange] = useState<DateRange | undefined>({
    from: new Date(Date.now() - 29 * 86400000),
    to: new Date(),
  });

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
