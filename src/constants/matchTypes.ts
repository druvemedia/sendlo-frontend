import type { MatchType } from "@/types/automation";

export const MATCH_TYPES: { value: MatchType; label: string; description: string }[] = [
  { value: "CONTAINS", label: "Contains", description: "Comment includes the keyword anywhere" },
  { value: "EXACT", label: "Exact match", description: "Comment is exactly the keyword, nothing else" },
  { value: "STARTS_WITH", label: "Starts with", description: "Comment begins with the keyword" },
  { value: "ENDS_WITH", label: "Ends with", description: "Comment ends with the keyword" },
  { value: "REGEX", label: "Regex", description: "Advanced — match using a regular expression" },
];

export const MATCH_TYPE_LABELS: Record<MatchType, string> = {
  CONTAINS: "Contains",
  EXACT: "Exact match",
  STARTS_WITH: "Starts with",
  ENDS_WITH: "Ends with",
  REGEX: "Regex",
};
