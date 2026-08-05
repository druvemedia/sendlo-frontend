"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MATCH_TYPES, isValidRegexPattern } from "@/constants/matchTypes";
import { cn } from "@/lib/utils";
import type { WizardStepProps } from "@/features/automation/components/wizard/wizard-types";

const SUGGESTIONS = ["link", "price", "course", "ebook"];

export function StepKeyword({ data, update }: WizardStepProps) {
  const regexInvalid = data.match_type === "REGEX" && data.keyword.length > 0 && !isValidRegexPattern(data.keyword);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="font-heading text-lg font-semibold">What keyword triggers it?</h2>
        <p className="text-sm text-muted-foreground">
          Sendlo watches comments on this account for this word and replies via DM.
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="keyword">{data.match_type === "REGEX" ? "Pattern" : "Keyword"}</Label>
        <Input
          id="keyword"
          value={data.keyword}
          onChange={(e) => update({ keyword: e.target.value })}
          placeholder={data.match_type === "REGEX" ? "e.g. ^(link|price)$" : "e.g. link"}
          aria-invalid={regexInvalid}
        />
        {regexInvalid && <p className="text-xs text-destructive">That&apos;s not a valid regular expression.</p>}
        <div className="mt-1 flex flex-wrap gap-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => update({ keyword: s })}
              className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Label>Match type</Label>
        {data.match_type === "REGEX" ? (
          <Select value={data.match_type} onValueChange={(v) => update({ match_type: v as typeof data.match_type })}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MATCH_TYPES.map((m) => (
                <SelectItem key={m.value} value={m.value}>
                  {m.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {MATCH_TYPES.map((m) => (
              <button
                key={m.value}
                type="button"
                onClick={() => update({ match_type: m.value })}
                className={cn(
                  "rounded-lg border border-border p-2.5 text-left text-xs transition-colors hover:bg-accent/40",
                  data.match_type === m.value && "border-primary bg-primary/5 ring-1 ring-primary"
                )}
              >
                <p className="font-medium">{m.label}</p>
              </button>
            ))}
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          {MATCH_TYPES.find((m) => m.value === data.match_type)?.description}
        </p>
      </div>
    </div>
  );
}
