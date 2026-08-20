"use client";

import { useState } from "react";
import { ChevronLeft, Clock, EyeOff, Heart, Info, Mic } from "lucide-react";
import { cn } from "@/lib/utils";
import { ButtonValue } from "./button-editor";

interface IgPreviewProps {
  baseMessage: string;
  baseButtons: ButtonValue[];
  followGateEnabled: boolean;
  followGateConfirmMessage: string;
  followGateConfirmButtonText?: string;
  followGatePromptMessage: string;
  followupEnabled: boolean;
  followupMessage: string;
  followupButtons: ButtonValue[];
  followupTimeoutHours: number;
  publicReplyEnabled: boolean;
  publicReplyMessage: string;
  hideEnabled: boolean;
  /** Creator's plan appends/prepends a watermark to every DM server-side (SEND_DM, and every
   * FOLLOW_GATE confirm/prompt/retry/unavailable message) — never PUBLIC_REPLY. Shown as a note here
   * so the preview doesn't imply the fan receives only the literal message_template text. */
  watermarkEnabled?: boolean;
  /** Omit to keep the "Test with a real comment" button disabled (e.g. not yet saved — the backend's
   * dry-run endpoint tests against a creator's real, already-published automations, so there's
   * nothing to test until this one exists). */
  onTest?: () => void;
}

function MessageCard({ text, buttons }: { text: string; buttons: ButtonValue[] }) {
  return (
    <div className="ml-auto max-w-[88%] overflow-hidden rounded-2xl border border-border bg-card">
      <p className="px-3 py-2.5 text-[12.5px] leading-relaxed">{text || "…"}</p>
      {buttons.map((b) => (
        <button
          key={b.id}
          type="button"
          className="block w-full border-t border-border py-2.5 text-center text-[12px] font-semibold text-primary"
        >
          {b.title || "Button"}
        </button>
      ))}
    </div>
  );
}

const FOLLOW_GATE_BUTTONS: ButtonValue[] = [
  { id: "visit-profile", title: "Visit Profile", kind: "LINK", url: "" },
  { id: "im-following", title: "I'm Following", kind: "REPLY", url: "" },
];

export function IgPreview({
  baseMessage,
  baseButtons,
  followGateEnabled,
  followGateConfirmMessage,
  followGateConfirmButtonText,
  followGatePromptMessage,
  followupEnabled,
  followupMessage,
  followupButtons,
  followupTimeoutHours,
  publicReplyEnabled,
  publicReplyMessage,
  hideEnabled,
  watermarkEnabled,
  onTest,
}: IgPreviewProps) {
  const [tab, setTab] = useState<"dm" | "comments">("dm");
  const confirmButtons: ButtonValue[] = [
    { id: "confirm", title: followGateConfirmButtonText || "Confirm", kind: "REPLY", url: "" },
  ];

  return (
    <div className="rounded-2xl border border-border bg-card p-4.5">
      <p className="mb-3 text-[11px] font-bold tracking-wide text-muted-foreground uppercase">Preview</p>

      <div className="mb-3.5 inline-flex w-full rounded-[11px] border border-border bg-secondary p-[3px]">
        <button
          type="button"
          onClick={() => setTab("dm")}
          className={cn(
            "flex-1 rounded-lg py-1.5 text-[12px] font-semibold text-muted-foreground",
            tab === "dm" && "bg-card text-foreground shadow-sm"
          )}
        >
          Direct Message
        </button>
        <button
          type="button"
          onClick={() => setTab("comments")}
          className={cn(
            "flex-1 rounded-lg py-1.5 text-[12px] font-semibold text-muted-foreground",
            tab === "comments" && "bg-card text-foreground shadow-sm"
          )}
        >
          Comments
        </button>
      </div>

      {tab === "dm" ? (
        <div className="overflow-hidden rounded-2xl border border-border">
          <div className="flex items-center gap-2.5 border-b border-border px-3 py-2.5">
            <ChevronLeft className="size-4.5 text-muted-foreground" />
            <span className="size-6.5 shrink-0 rounded-full bg-gradient-to-br from-primary via-[#33A6FF] to-[#6C5CE7]" />
            <div className="leading-tight">
              <p className="text-[12.5px] font-semibold">Your Business</p>
              <p className="text-[10.5px] text-muted-foreground">Auto-reply</p>
            </div>
            <Info className="ml-auto size-4 text-muted-foreground" />
          </div>
          <div className="flex min-h-[130px] flex-col gap-2.5 bg-background p-3">
            {followGateEnabled ? (
              <>
                <div className="flex items-center gap-2 self-center text-[10px] font-medium text-muted-foreground">
                  <span className="h-px w-6 bg-border" />
                  1. Access Confirmation
                  <span className="h-px w-6 bg-border" />
                </div>
                <MessageCard text={followGateConfirmMessage || "Click below to get access"} buttons={confirmButtons} />

                <div className="my-1 rounded-xl border border-border/60 bg-secondary/50 p-2.5 text-center text-[10.5px] text-muted-foreground">
                  <span className="font-semibold text-foreground">Already following?</span> → Access granted immediately
                  <br />
                  <span className="font-semibold text-foreground">Not following?</span> → Follow Gate prompt sent below:
                </div>

                <div className="flex items-center gap-2 self-center text-[10px] font-medium text-muted-foreground">
                  <span className="h-px w-6 bg-border" />
                  2. Follow Verification
                  <span className="h-px w-6 bg-border" />
                </div>
                <MessageCard text={followGatePromptMessage || "Follow this to unlock"} buttons={FOLLOW_GATE_BUTTONS} />

                <div className="flex items-center gap-2 self-center text-[10px] font-medium text-muted-foreground">
                  <span className="h-px w-6 bg-border" />
                  Protected Content (After Follow Verified)
                  <span className="h-px w-6 bg-border" />
                </div>
                <MessageCard text={baseMessage} buttons={baseButtons} />
              </>
            ) : (
              <MessageCard text={baseMessage} buttons={baseButtons} />
            )}
            {followupEnabled && (
              <>
                <div className="flex items-center gap-2 self-center text-[10px] text-muted-foreground">
                  <span className="h-px w-6 bg-border" />
                  waits {followupTimeoutHours}h for their reply
                  <span className="h-px w-6 bg-border" />
                </div>
                <MessageCard text={followupMessage} buttons={followupButtons} />
              </>
            )}
            {watermarkEnabled && (
              <p className="self-center text-center text-[10px] text-muted-foreground">
                + your plan&apos;s watermark is added to every DM above
              </p>
            )}
            <p className="mr-1 self-end text-[10px] text-muted-foreground">Just now</p>
          </div>
          <div className="flex items-center gap-2 border-t border-border px-3 py-2.5">
            <span className="flex-1 rounded-full bg-secondary px-3 py-1.5 text-[11.5px] text-muted-foreground">
              Message…
            </span>
            <Mic className="size-4 text-muted-foreground" />
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border">
          <div className="flex items-center gap-2 border-b border-border px-3 py-2.5 text-[11.5px] font-semibold text-muted-foreground">
            <span className="size-6.5 rounded-md bg-gradient-to-br from-[#DD2A7B] to-[#8134AF]" />
            Comments on your post
          </div>
          <div className={cn("relative flex gap-2.5 p-3", hideEnabled && "opacity-40")}>
            <span className="size-6.5 shrink-0 rounded-full bg-gradient-to-br from-[#F58529] via-[#DD2A7B] to-[#8134AF]" />
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] leading-snug">
                <b className="font-semibold">jordan.k</b> Any giveaways this week? 🙋
              </p>
              <div className="mt-1 flex gap-3 text-[10.5px] font-semibold text-muted-foreground">
                <span>2h</span>
                <span>Reply</span>
              </div>
            </div>
            <Heart className="mt-0.5 size-3 shrink-0 text-muted-foreground" />
            {hideEnabled && (
              <span className="absolute inset-0 flex items-center justify-center gap-1.5 bg-card/70 text-[10.5px] font-bold text-muted-foreground backdrop-blur-[1px]">
                <EyeOff className="size-3" />
                Hidden from others
              </span>
            )}
          </div>
          {publicReplyEnabled && (
            <div className="flex gap-2.5 py-3 pr-3 pl-9">
              <span className="size-6 shrink-0 rounded-full bg-gradient-to-br from-primary via-[#33A6FF] to-[#6C5CE7]" />
              <div className="min-w-0 flex-1">
                <p className="text-[12.5px] leading-snug">
                  <b className="font-semibold">yourbusiness</b> {publicReplyMessage || "…"}
                </p>
                <div className="mt-1 flex gap-3 text-[10.5px] font-semibold text-muted-foreground">
                  <span>Just now</span>
                  <span>Reply</span>
                </div>
              </div>
              <Heart className="mt-0.5 size-3 shrink-0 text-muted-foreground" />
            </div>
          )}
        </div>
      )}

      <button
        type="button"
        disabled={!onTest}
        onClick={onTest}
        className={cn(
          "mt-3.5 flex w-full items-center justify-center gap-1.5 rounded-[11px] border border-border py-2.5 text-[12.5px] font-semibold",
          onTest ? "text-foreground hover:bg-secondary/50" : "cursor-not-allowed text-muted-foreground"
        )}
      >
        <Clock className="size-3.5" />
        Test with a real comment
      </button>
      {!onTest && (
        <p className="mt-1.5 text-center text-[10.5px] leading-relaxed text-muted-foreground">
          Available once you&apos;ve saved this Auto Reply.
        </p>
      )}
    </div>
  );
}
