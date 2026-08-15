"use client";

import { useState } from "react";
import { ChevronLeft, Clock, EyeOff, Heart, Info, Mic } from "lucide-react";
import { cn } from "@/lib/utils";
import { ButtonValue } from "./button-editor";

interface IgPreviewProps {
  baseMessage: string;
  baseButtons: ButtonValue[];
  followGateEnabled: boolean;
  followGatePromptMessage: string;
  followupEnabled: boolean;
  followupMessage: string;
  followupButtons: ButtonValue[];
  followupTimeoutHours: number;
  publicReplyEnabled: boolean;
  publicReplyMessage: string;
  hideEnabled: boolean;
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

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const FOLLOW_GATE_BUTTONS: ButtonValue[] = [
  { id: "visit-profile", title: "Visit Profile", kind: "LINK", url: "" },
  { id: "im-following", title: "I'm Following", kind: "REPLY", url: "" },
];

export function IgPreview({
  baseMessage,
  baseButtons,
  followGateEnabled: _followGateEnabled,
  followGatePromptMessage: _followGatePromptMessage,
  followupEnabled,
  followupMessage,
  followupButtons,
  followupTimeoutHours,
  publicReplyEnabled,
  publicReplyMessage,
  hideEnabled,
}: IgPreviewProps) {
  const [tab, setTab] = useState<"dm" | "comments">("dm");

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
            <MessageCard text={baseMessage} buttons={baseButtons} />
            {/* Follow Gate temporarily commented out
            {followGateEnabled && (
              <>
                <div className="flex items-center gap-2 self-center text-[10px] text-muted-foreground">
                  <span className="h-px w-6 bg-border" />
                  requires a follow to continue
                  <span className="h-px w-6 bg-border" />
                </div>
                <MessageCard text={followGatePromptMessage} buttons={FOLLOW_GATE_BUTTONS} />
              </>
            )}
            */}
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
        disabled
        className="mt-3.5 flex w-full cursor-not-allowed items-center justify-center gap-1.5 rounded-[11px] border border-border py-2.5 text-[12.5px] font-semibold text-muted-foreground"
      >
        <Clock className="size-3.5" />
        Test with a real comment
      </button>
      <p className="mt-1.5 text-center text-[10.5px] leading-relaxed text-muted-foreground">
        Available once you&apos;ve saved this Auto Reply.
      </p>
    </div>
  );
}
