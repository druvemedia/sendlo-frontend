import { z } from "zod";
import type { GmbCtaActionType, GmbPost, GmbPostGenerateInput, GmbPostType, GmbPostUpdateInput, GmbPostWorkflowStatus } from "@/types/gmb";
import { GmbActionBlockedError } from "@/lib/gmbReply";

/* ---------------------------------------------------------------- workflow guards (§8, §9) */

/**
 * The Local Post workflow's allowed actions per `workflow_status` (contract §8/§9):
 *
 *   GENERATED / EDITED → edit, approve                 (publish unavailable)
 *   APPROVED           → edit, publish*
 *   PUBLISHED          → edit only                     (editing starts a NEW version; it never edits the live post)
 *   PUBLISH_FAILED     → edit, retry publish*          (a definitive failure — retry is safe, user-initiated)
 *   PUBLISH_UNKNOWN    → edit ONLY                     (outcome unconfirmed: publish/retry are blocked outright)
 *   DISCARDED          → restore ONLY                  (POST-MGMT-2; restore returns it to GENERATED/EDITED)
 *
 *   POST-MGMT-2: discard exists only for GENERATED / EDITED / APPROVED / PUBLISH_FAILED — never for a post
 *   that is or was live on Google (PUBLISHED / UNPUBLISHED) or whose outcome is unknown (PUBLISH_UNKNOWN),
 *   nor for any post with a `published_at` (POST-MGMT-3: e.g. a published post the owner then edited — its
 *   earlier version is still live on Google, and the backend refuses the discard).
 *
 *   * only when post_type === "UPDATE". OFFER and EVENT can be drafted, edited and approved but never
 *     published, so no publish or retry control exists for them in ANY state.
 *
 * Used to decide which controls exist and again inside the mutation hooks. The backend stays authoritative.
 * A null or unrecognised status permits nothing.
 */
export interface PostGuards {
  canEdit: boolean;
  canApprove: boolean;
  canPublish: boolean;
  publishLabel: string;
  canDiscard: boolean;
  canRestore: boolean;
}

const NONE: PostGuards = {
  canEdit: false,
  canApprove: false,
  canPublish: false,
  publishLabel: "Publish to Google",
  canDiscard: false,
  canRestore: false,
};

const BY_STATUS: Record<GmbPostWorkflowStatus, Partial<PostGuards>> = {
  GENERATED: { canEdit: true, canApprove: true, canDiscard: true },
  EDITED: { canEdit: true, canApprove: true, canDiscard: true },
  APPROVED: { canEdit: true, canPublish: true, canDiscard: true },
  PUBLISHED: { canEdit: true },
  PUBLISH_FAILED: { canEdit: true, canPublish: true, publishLabel: "Retry Publish", canDiscard: true },
  PUBLISH_UNKNOWN: { canEdit: true },
  UNPUBLISHED: { canEdit: true },
  DISCARDED: { canRestore: true },
};

/**
 * GMB-12H-1: the live-Google-post actions. Unlike `postGuards`, these come straight from the backend's own
 * computed flags (it also checks the post type and whether the post's Google link has expired) — never from
 * `workflow_status`. A backend that does not send them permits nothing.
 */
export function liveGoogleGuards(post: Pick<GmbPost, "can_update_on_google" | "can_unpublish_from_google"> | null | undefined) {
  return {
    canUpdateOnGoogle: post?.can_update_on_google === true,
    canUnpublishFromGoogle: post?.can_unpublish_from_google === true,
  };
}

/** The editor's starting values for "Update on Google": what is live now (the approved snapshot). */
export function postToLiveEditorValues(post: GmbPost): PostEditorValues {
  return {
    title: post.approved_title ?? "",
    body: post.approved_body ?? "",
    cta_text: post.approved_cta_text ?? "",
    cta_action_type: post.approved_cta_action_type ?? "NONE",
    cta_url: post.approved_cta_url ?? "",
  };
}

/** Only UPDATE posts have a publish path (they map to Google's STANDARD topic type). */
export function isPublishSupported(post: Pick<GmbPost, "post_type">): boolean {
  return post.post_type === "UPDATE";
}

export function postGuards(
  post: (Pick<GmbPost, "workflow_status" | "post_type"> & Partial<Pick<GmbPost, "published_at">>) | null | undefined,
): PostGuards {
  if (!post) return NONE;
  const status = post.workflow_status;
  if (!status || !Object.prototype.hasOwnProperty.call(BY_STATUS, status)) return NONE;
  const g = { ...NONE, ...BY_STATUS[status] };
  if (!isPublishSupported(post)) g.canPublish = false;
  if (post.published_at) g.canDiscard = false;
  return g;
}

export const POST_BLOCKED_MESSAGES = {
  edit: "This post can't be edited right now. Reload it and try again.",
  approve: "This post can't be approved in its current state.",
  publish: "This post can't be published in its current state.",
  publishUnsupported: "Publishing OFFER and EVENT posts isn't supported yet.",
  googleUpdate: "This post can't be updated on Google right now. Reload it and try again.",
  unpublish: "This post can't be removed from Google right now. Reload it and try again.",
  discard: "This post can't be discarded in its current state.",
  restore: "Only a discarded post can be restored.",
  publishPhotoPending: "This post's photo isn't ready yet. Confirm that you want to publish it without a photo.",
} as const;

export function postBlockedError(kind: keyof typeof POST_BLOCKED_MESSAGES): GmbActionBlockedError {
  return new GmbActionBlockedError(POST_BLOCKED_MESSAGES[kind]);
}

export const POST_TYPE_LABELS: Record<GmbPostType, string> = { UPDATE: "Update", OFFER: "Offer", EVENT: "Event" };

export function postTypeLabel(type: string): string {
  return Object.prototype.hasOwnProperty.call(POST_TYPE_LABELS, type) ? POST_TYPE_LABELS[type as GmbPostType] : type;
}

/* --------------------------------------------------------------- structured CTA (§10) */

export const CTA_ACTION_TYPES: readonly GmbCtaActionType[] = ["BOOK", "ORDER", "SHOP", "LEARN_MORE", "SIGN_UP", "CALL"];

/** Every type except CALL needs a link; CALL uses the location's own phone number and must carry none. */
export const CTA_TYPES_REQUIRING_URL: readonly GmbCtaActionType[] = ["BOOK", "ORDER", "SHOP", "LEARN_MORE", "SIGN_UP"];

export const CTA_LABELS: Record<GmbCtaActionType, string> = {
  BOOK: "Book",
  ORDER: "Order",
  SHOP: "Shop",
  LEARN_MORE: "Learn more",
  SIGN_UP: "Sign up",
  CALL: "Call",
};

/** UI-only sentinel for "no structured button"; it is converted to `null` in the API payload. */
export type CtaChoice = GmbCtaActionType | "NONE";

export function ctaRequiresUrl(choice: CtaChoice): boolean {
  return (CTA_TYPES_REQUIRING_URL as readonly string[]).includes(choice);
}

export function ctaLabel(type: string | null | undefined): string | null {
  if (!type) return null;
  return Object.prototype.hasOwnProperty.call(CTA_LABELS, type) ? CTA_LABELS[type as GmbCtaActionType] : type;
}

export const POST_TITLE_MAX = 255;
export const POST_CTA_TEXT_MAX = 255;
export const POST_CTA_URL_MAX = 2048;
export const POST_BODY_MIN = 10;
// There is deliberately no client-side maximum for the body: the contract's GMB_POST_AI_OUTPUT_MAX_CHARS
// (default 1500) is server configuration that the frontend cannot read, so the backend's 422 is the only
// authority on the real limit.

// The contract rejects control characters in the body, title, CTA text and link, and makes no exception
// for line breaks or tabs — so every one of them is rejected uniformly (Unicode category Cc: U+0000–U+001F
// and U+007F–U+009F). Input is never stripped or normalised: the owner sees a validation message instead.
// Nothing beyond "control characters" is restricted (accents, emoji, zero-width and other format
// characters are not control characters).
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;

export interface CtaFieldValues {
  cta_action_type: CtaChoice;
  cta_url: string;
}

/** The CTA rules, in one place: returns an error for the URL field, or null when the pair is valid.
 * A stale URL under NONE/CALL is not an error — it's cleared by the editor and never sent. */
export function validateCtaUrl({ cta_action_type, cta_url }: CtaFieldValues): string | null {
  if (!ctaRequiresUrl(cta_action_type)) return null;
  const url = cta_url.trim();
  if (url === "") return "Enter the link this button should open.";
  if (url.length > POST_CTA_URL_MAX) return `The link can be at most ${POST_CTA_URL_MAX} characters.`;
  if (CONTROL.test(url)) return "The link can't contain control characters.";
  if (!/^https?:\/\/\S+$/.test(url)) return "The link must start with http:// or https://.";
  return null;
}

/* ------------------------------------------------------------------- editor form model */

export interface PostEditorValues {
  title: string;
  body: string;
  cta_text: string;
  cta_action_type: CtaChoice;
  cta_url: string;
}

/**
 * The editor's starting state: the owner's edit (`edited_*`) where there is one, otherwise the original
 * generated value. Never `approved_*` — that is a frozen snapshot, not a draft. The structured CTA has no
 * generated original, so it only ever comes from `edited_cta_*`.
 */
export function postToEditorValues(post: GmbPost): PostEditorValues {
  return {
    title: post.edited_title ?? post.title ?? "",
    body: post.edited_body ?? post.body ?? "",
    cta_text: post.edited_cta_text ?? post.cta_text ?? "",
    cta_action_type: post.edited_cta_action_type ?? "NONE",
    cta_url: post.edited_cta_url ?? "",
  };
}

const optional = (v: string): string | null => {
  const t = v.trim();
  return t === "" ? null : t;
};

/**
 * Builds the COMPLETE PUT payload from the editor's current live values — all five fields, every time
 * (contract §11). A field the owner emptied is an explicit `null`; nothing is ever left `undefined`, and
 * nothing is computed as "what changed". The structured CTA follows §10: NONE → null/null, CALL → its type
 * with a null URL (a stale URL is dropped), everything else → type + trimmed URL.
 */
export function buildPostUpdate(values: PostEditorValues): GmbPostUpdateInput {
  const type: GmbCtaActionType | null = values.cta_action_type === "NONE" ? null : values.cta_action_type;
  return {
    title: optional(values.title),
    body: values.body.trim(),
    cta_text: optional(values.cta_text),
    cta_action_type: type,
    cta_url: type !== null && ctaRequiresUrl(type) ? values.cta_url.trim() : null,
  };
}

export const postEditorSchema = z
  .object({
    title: z
      .string()
      .max(POST_TITLE_MAX, `The title can be at most ${POST_TITLE_MAX} characters.`)
      .refine((v) => !CONTROL.test(v), "The title can't contain control characters."),
    body: z
      .string()
      .refine((v) => v.trim().length >= POST_BODY_MIN, `Write at least ${POST_BODY_MIN} characters.`)
      .refine((v) => !CONTROL.test(v), "The post can't contain control characters (this includes line breaks and tabs)."),
    cta_text: z
      .string()
      .max(POST_CTA_TEXT_MAX, `The CTA text can be at most ${POST_CTA_TEXT_MAX} characters.`)
      .refine((v) => !CONTROL.test(v), "The CTA text can't contain control characters."),
    cta_action_type: z.enum(["NONE", ...CTA_ACTION_TYPES]),
    cta_url: z.string(),
  })
  .superRefine((v, ctx) => {
    const error = validateCtaUrl(v);
    if (error) ctx.addIssue({ code: "custom", path: ["cta_url"], message: error });
  });

/* ------------------------------------------------------------------------- generation */

export interface PostGenerateValues {
  post_type: GmbPostType;
  topic: string;
  details: string;
  cta_text: string;
  offer_details: string;
  event_details: string;
}

export const postGenerateSchema = z
  .object({
    post_type: z.enum(["UPDATE", "OFFER", "EVENT"]),
    topic: z.string(),
    details: z.string(),
    cta_text: z.string().max(POST_CTA_TEXT_MAX, `The CTA text can be at most ${POST_CTA_TEXT_MAX} characters.`),
    offer_details: z.string(),
    event_details: z.string(),
  })
  .superRefine((v, ctx) => {
    if (v.post_type === "OFFER" && v.offer_details.trim() === "") {
      ctx.addIssue({ code: "custom", path: ["offer_details"], message: "Describe the offer so the AI has something to work with." });
    }
    if (v.post_type === "EVENT" && v.event_details.trim() === "") {
      ctx.addIssue({ code: "custom", path: ["event_details"], message: "Describe the event so the AI has something to work with." });
    }
  });

/** Only what the owner filled in is sent; `offer_details` / `event_details` only for their own type. */
export function buildGenerateInput(values: PostGenerateValues): GmbPostGenerateInput {
  const input: GmbPostGenerateInput = { post_type: values.post_type };
  const topic = optional(values.topic);
  const details = optional(values.details);
  const ctaText = optional(values.cta_text);
  if (topic !== null) input.topic = topic;
  if (details !== null) input.details = details;
  if (ctaText !== null) input.cta_text = ctaText;
  if (values.post_type === "OFFER") input.offer_details = values.offer_details.trim();
  if (values.post_type === "EVENT") input.event_details = values.event_details.trim();
  return input;
}

/* --------------------------------------------------------------------------- display */

/** The effective draft shown for a post that isn't frozen yet: the owner's edit, else the original. */
export function effectiveTitle(post: GmbPost): string | null {
  return post.edited_title ?? post.title;
}
export function effectiveBody(post: GmbPost): string {
  return post.edited_body ?? post.body ?? "";
}

/** What is known about the post on Google itself, kept apart from Sendlo's own workflow state. */
export function googlePostLine(post: GmbPost): string | null {
  if (post.workflow_status === "PUBLISHED") return "Published on Google";
  if (post.workflow_status === "PUBLISH_UNKNOWN") return "Google outcome not confirmed";
  if (post.workflow_status === "UNPUBLISHED") return "Removed from Google";
  if (post.published_at) return "An earlier version was published on Google";
  return null;
}
