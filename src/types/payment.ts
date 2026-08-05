// Mirrors payment-service exactly — "Payment Service 2.0" — see
// docs/frontend-integration/08-payment-service.md and
// docs/frontend-handbook/05-api-integration-guide.md's PAYMENT-SERVICE section.
// Real, implemented, Razorpay-based billing — not gated by, and does not
// gate, anything else.

export type BillingInterval = "MONTHLY" | "YEARLY" | "ONE_TIME";
export type SubscriptionStatus = "PENDING" | "TRIAL" | "ACTIVE" | "PAST_DUE" | "CANCELLED" | "EXPIRED";
export type PaymentStatus = "CREATED" | "AUTHORIZED" | "CAPTURED" | "FAILED" | "REFUNDED";
export type InvoiceStatus = "ISSUED" | "PAID" | "VOID";
export type RenewalMode = "AUTO" | "MANUAL";
export type PlanCta = "BUY_NOW" | "START_TRIAL" | "CONTACT_SALES" | "COMING_SOON";

// -1 = unlimited, {} (Enterprise only) = fully negotiated/nothing fixed.
// monthly_messages/monthly_comments/monthly_dm are configuration only — no
// service anywhere exposes a "used" count for these, don't build a live meter.
export interface PlanLimits {
  accounts?: number;
  automations?: number;
  workflow_steps?: number;
  message_templates?: number;
  active_workflows?: number;
  monthly_messages?: number;
  monthly_comments?: number;
  monthly_dm?: number;
}

export interface WatermarkConfig {
  enabled: boolean;
  type: "text" | "image";
  text: string | null;
  image: string | null;
  position: "footer" | "header" | "prefix" | "suffix";
  opacity: number;
  size: "small" | "medium" | "large";
}

export interface PlanFeatures {
  instagram?: { enabled: boolean; interactive_buttons: boolean; public_reply: boolean; hide_comment: boolean };
  workflow?: { builder: boolean; wait_step: boolean; media_specific_automation: boolean };
  branding?: { watermark: WatermarkConfig };
  support?: { priority: boolean };
}

export interface PlanDisplay {
  display_name?: string;
  badge?: string | null;
  is_popular?: boolean;
  is_recommended?: boolean;
  show_in_pricing?: boolean;
  sort_order?: number;
  category?: "individual" | "business" | "enterprise";
  highlight_color?: string | null;
  background_color?: string | null;
  border_color?: string | null;
  button_text?: string;
  cta?: PlanCta;
  pricing?: { primary?: string; secondary?: string; savings_badge?: string };
}

export interface Plan {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  amount: number; // paise
  currency: string;
  billing_interval: BillingInterval;
  trial_days: number;
  limits: PlanLimits;
  features: PlanFeatures;
  allow_auto_subscription: boolean;
  allow_manual_payment: boolean;
  customizable: boolean;
  display: PlanDisplay;
  created_at: string;
}

// GET /plans — real rows have every Plan field; the two synthesized entries
// (Free, Enterprise) have id/amount/currency/billing_interval/trial_days/
// created_at all null. Always render the action button off display.cta, never
// off slug/name/id === null.
export interface CatalogPlanEntry
  extends Omit<Plan, "id" | "amount" | "currency" | "billing_interval" | "trial_days" | "created_at"> {
  id: string | null;
  amount: number | null;
  currency: string | null;
  billing_interval: BillingInterval | null;
  trial_days: number | null;
  created_at: string | null;
}

export interface FeatureCatalogEntry {
  key: string;
  label: string;
  icon: string | null;
}

export interface PlanCatalog {
  features: FeatureCatalogEntry[];
  plans: CatalogPlanEntry[];
}

export interface BillingStatus {
  payment_pending: boolean;
  subscription_status: SubscriptionStatus | "NONE";
  renewal_mode: RenewalMode | null;
  next_billing: string | null;
  plan: Plan | null;
}

export interface CurrentPlan {
  plan: string; // display name, or "Free"
  limits: PlanLimits;
  features: PlanFeatures;
}

export interface Subscription {
  id: string;
  plan_id: string;
  status: SubscriptionStatus;
  trial_end: string | null;
  current_period_start: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  cancelled_at: string | null;
  short_url: string | null; // fallback link only, never the primary checkout path
  renewal_mode: RenewalMode;
  grace_until: string | null; // set while PAST_DUE and still within grace; entitled until this passes
  pending_plan_id: string | null; // set by change-plan with effective: "next_cycle"
  created_at: string;
  updated_at: string;
}

export interface Payment {
  id: string;
  plan_id: string;
  subscription_id: string | null;
  provider_order_id: string | null;
  provider_payment_id: string | null;
  amount: number; // paise
  currency: string;
  status: PaymentStatus;
  method: string | null;
  error_code: string | null;
  error_description: string | null;
  captured_at: string | null;
  created_at: string;
}

export interface Invoice {
  id: string;
  subscription_id: string | null;
  payment_id: string | null;
  provider_invoice_id: string;
  provider_invoice_number: string | null;
  amount: number; // paise
  currency: string;
  status: InvoiceStatus;
  invoice_url: string | null;
  issued_at: string | null;
  paid_at: string | null;
  created_at: string;
}

export interface CreateCheckoutInput {
  planId: string;
  renewalMode?: RenewalMode; // only matters for MONTHLY/YEARLY plans, defaults to AUTO server-side
  idempotencyKey: string;
}

// POST /checkout/order's response shape depends on checkout_type — branch on
// it, never assume one shape covers both paths. As of Payment Service 2.0,
// BOTH types open in-app via the same Checkout.js widget (order_id mode vs.
// subscription_id mode) — short_url is a fallback link only.
export type CheckoutResponse =
  | {
      checkout_type: "order";
      razorpay_key_id: string;
      plan: Plan;
      order_id: string;
      payment_id: string; // Sendlo's own Payment UUID — poll GET /checkout/session/{payment_id}
      amount: number; // paise
      currency: string;
    }
  | {
      checkout_type: "subscription";
      razorpay_key_id: string;
      plan: Plan;
      subscription_id: string; // Sendlo's own UUID — poll GET /checkout/session/{subscription_id}
      provider_subscription_id: string; // hand this to Checkout.js in subscription_id mode
      short_url: string; // fallback only — do not redirect here by default
      status: "PENDING";
    };

export interface VerifyCheckoutInput {
  razorpay_payment_id: string;
  razorpay_signature: string;
  razorpay_order_id?: string;
  razorpay_subscription_id?: string;
}

export type CheckoutSessionState = "CREATED" | "VERIFYING" | "PENDING" | "PAID" | "FAILED" | "EXPIRED" | "CANCELLED";

export interface CheckoutSession {
  state: CheckoutSessionState;
  payment: { id: string; amount: number; currency: string } | null;
  subscription: Subscription | null;
  failure_reason: string | null;
  retry_allowed: boolean; // server-computed — never infer a Retry button from state alone
}

export interface ChangePlanInput {
  planId: string;
  effective?: "immediate" | "next_cycle"; // defaults to next_cycle; immediate is upgrade-only
}

export type ChangePlanResponse =
  | { effective: "next_cycle"; subscription: Subscription; checkout: null }
  | { effective: "immediate"; subscription: null; checkout: CheckoutResponse };

export interface RetryPaymentResponse {
  payment_id: string; // the original FAILED payment, reference only
  checkout: CheckoutResponse; // track checkout.payment_id, not the top-level payment_id
}
