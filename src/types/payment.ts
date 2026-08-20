export type BillingInterval = "MONTHLY" | "YEARLY" | "ONE_TIME";
export type SubscriptionStatus = "PENDING" | "TRIAL" | "ACTIVE" | "PAST_DUE" | "CANCELLED" | "EXPIRED";
export type PaymentStatus = "CREATED" | "AUTHORIZED" | "CAPTURED" | "FAILED" | "REFUNDED";
export type InvoiceStatus = "ISSUED" | "PAID" | "VOID";
export type CheckoutSessionState = "CREATED" | "VERIFYING" | "PENDING" | "PAID" | "FAILED" | "EXPIRED" | "CANCELLED";
export type PlanCta = "BUY_NOW" | "START_TRIAL" | "CONTACT_SALES" | "COMING_SOON";

export interface PlanLimits {
  accounts?: number;
  automations?: number;
  workflow_steps?: number;
  message_templates?: number;
  active_workflows?: number;
  // These three are the plan-configured caps only. "Used" values for them come from usage-service's
  // GET /usage (see src/api/usage.ts / useUsageSummary), not from this object.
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
  workflow?: { builder: boolean; wait_step: boolean; media_specific_automation: boolean; follow_gate?: boolean };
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
  amount: number;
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

// GET /plans — real rows plus two synthesized, non-purchasable entries (Free, Enterprise) with
// id/amount/currency/billing_interval/trial_days/created_at all null.
export interface CatalogPlanEntry
  extends Omit<Plan, "id" | "amount" | "currency" | "billing_interval" | "trial_days" | "created_at"> {
  id: string | null;
  amount: number | null;
  currency: string | null;
  billing_interval: BillingInterval | null;
  trial_days: number | null;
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
  renewal_mode: "AUTO" | "MANUAL" | null;
  next_billing: string | null;
  plan: Plan | null;
}

// GET /plans/current — `plan` is a real Plan object (Free is now backed by a canonical `slug: "free"`
// row, not a bare display-name string). `null` only in the disaster-recovery edge case where the
// Free plan row's own migration hasn't run yet — never a normal runtime state, but still nullable.
export interface CurrentPlan {
  plan: Plan | null;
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
  short_url: string | null;
  renewal_mode: "AUTO" | "MANUAL";
  grace_until: string | null;
  pending_plan_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Payment {
  id: string;
  plan_id: string;
  subscription_id: string | null;
  provider_order_id: string | null;
  provider_payment_id: string | null;
  amount: number;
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
  amount: number;
  currency: string;
  status: InvoiceStatus;
  invoice_url: string | null;
  issued_at: string | null;
  paid_at: string | null;
  created_at: string;
}

// --- Checkout ---
export interface CheckoutOrderInput {
  plan_id: string;
  // Default "AUTO" server-side if omitted. Only send "MANUAL" for a plan whose
  // `allow_manual_payment` is true — the backend 409s (RenewalModeNotAllowed) otherwise.
  renewal_mode?: "AUTO" | "MANUAL";
}

export interface CheckoutOrderResponse {
  checkout_type: "order";
  razorpay_key_id: string;
  plan: Plan;
  order_id: string;
  payment_id: string;
  amount: number;
  currency: string;
}

export interface CheckoutSubscriptionResponse {
  checkout_type: "subscription";
  razorpay_key_id: string;
  plan: Plan;
  subscription_id: string;
  provider_subscription_id: string;
  short_url: string;
  status: "PENDING";
}

export type CheckoutResponse = CheckoutOrderResponse | CheckoutSubscriptionResponse;

export interface CheckoutVerifyInput {
  razorpay_payment_id: string;
  razorpay_signature: string;
  razorpay_order_id?: string;
  razorpay_subscription_id?: string;
}

export interface CheckoutSession {
  state: CheckoutSessionState;
  payment: { id: string; amount: number; currency: string } | null;
  subscription: Subscription | null;
  failure_reason: string | null;
  retry_allowed: boolean;
}

export interface ChangePlanInput {
  plan_id: string;
  effective?: "immediate" | "next_cycle";
}

export type ChangePlanResponse =
  | { effective: "next_cycle"; subscription: Subscription; checkout: null }
  | { effective: "immediate"; subscription: null; checkout: CheckoutResponse };

export interface RetryPaymentResponse {
  payment_id: string;
  checkout: CheckoutOrderResponse;
}
