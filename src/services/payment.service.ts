import { paymentApiClient } from "@/lib/api/payment-client";
import { unwrap } from "@/lib/api/create-client";
import type { ApiEnvelope } from "@/lib/api/envelope";
import type {
  BillingStatus,
  ChangePlanInput,
  ChangePlanResponse,
  CheckoutResponse,
  CheckoutSession,
  CreateCheckoutInput,
  CurrentPlan,
  Invoice,
  Payment,
  Plan,
  PlanCatalog,
  RetryPaymentResponse,
  Subscription,
  VerifyCheckoutInput,
} from "@/types/payment";

// One-to-one mirror of payment-service's /api/v1/{plans,checkout,subscription,
// payments,invoices,billing} routes — "Payment Service 2.0", see
// docs/frontend-integration/08-payment-service.md. No mock branch, no
// capability gate: billing is independent of email/phone/Instagram
// verification and does not gate automation-service in return.
export const paymentService = {
  async listPlans(): Promise<PlanCatalog> {
    const { data } = await paymentApiClient.get<ApiEnvelope<PlanCatalog>>("/plans");
    return unwrap(data);
  },

  async getPlan(planId: string): Promise<Plan> {
    const { data } = await paymentApiClient.get<ApiEnvelope<Plan>>(`/plans/${planId}`);
    return unwrap(data);
  },

  // Never 404s — free-tier defaults for a subscription-less caller.
  async getCurrentPlan(): Promise<CurrentPlan> {
    const { data } = await paymentApiClient.get<ApiEnvelope<CurrentPlan>>("/plans/current");
    return unwrap(data);
  },

  // Never 404s — the single-call billing-portal entry point.
  async getBillingStatus(): Promise<BillingStatus> {
    const { data } = await paymentApiClient.get<ApiEnvelope<BillingStatus>>("/billing/status");
    return unwrap(data);
  },

  // Body is only { plan_id, renewal_mode? } — the backend always derives
  // amount/currency from the plan row; a client can never influence what
  // gets charged.
  async createCheckout({ planId, renewalMode, idempotencyKey }: CreateCheckoutInput): Promise<CheckoutResponse> {
    const { data } = await paymentApiClient.post<ApiEnvelope<CheckoutResponse>>(
      "/checkout/order",
      { plan_id: planId, ...(renewalMode ? { renewal_mode: renewalMode } : {}) },
      { headers: { "Idempotency-Key": idempotencyKey } }
    );
    return unwrap(data);
  },

  // Verifies Razorpay's own callback signature only — writes a
  // client_verified_at marker and nothing else, never activates anything.
  async verifyCheckout(input: VerifyCheckoutInput): Promise<{ verified: true }> {
    const { data } = await paymentApiClient.post<ApiEnvelope<{ verified: true }>>("/checkout/verify", input);
    return unwrap(data);
  },

  // The endpoint the success/failure screen is built on — id is a payment_id
  // (order path) or subscription_id (subscription path).
  async getCheckoutSession(id: string): Promise<CheckoutSession> {
    const { data } = await paymentApiClient.get<ApiEnvelope<CheckoutSession>>(`/checkout/session/${id}`);
    return unwrap(data);
  },

  // 404 SubscriptionNotFound means "no subscription yet" — callers must treat
  // that as a normal empty state, not an error (guide §10.2).
  async getSubscription(): Promise<Subscription> {
    const { data } = await paymentApiClient.get<ApiEnvelope<Subscription>>("/subscription");
    return unwrap(data);
  },

  async cancelSubscription(input: { cancel_at_period_end?: boolean } = {}): Promise<Subscription> {
    const { data } = await paymentApiClient.post<ApiEnvelope<Subscription>>("/subscription/cancel", input);
    return unwrap(data);
  },

  async resumeSubscription(): Promise<Subscription> {
    const { data } = await paymentApiClient.post<ApiEnvelope<Subscription>>("/subscription/resume");
    return unwrap(data);
  },

  // Only for renewal_mode: "MANUAL" — same checkout_type: "order" shape as
  // POST /checkout/order, hand it to Checkout.js the same way.
  async manualRenewSubscription(): Promise<CheckoutResponse> {
    const { data } = await paymentApiClient.post<ApiEnvelope<CheckoutResponse>>("/subscription/manual-renew");
    return unwrap(data);
  },

  async changePlan({ planId, effective }: ChangePlanInput): Promise<ChangePlanResponse> {
    const { data } = await paymentApiClient.post<ApiEnvelope<ChangePlanResponse>>("/subscription/change-plan", {
      plan_id: planId,
      ...(effective ? { effective } : {}),
    });
    return unwrap(data);
  },

  async listPayments(): Promise<Payment[]> {
    const { data } = await paymentApiClient.get<ApiEnvelope<Payment[]>>("/payments");
    return unwrap(data);
  },

  async getPayment(paymentId: string): Promise<Payment> {
    const { data } = await paymentApiClient.get<ApiEnvelope<Payment>>(`/payments/${paymentId}`);
    return unwrap(data);
  },

  // Only a FAILED one-time or MANUAL-renewal payment — track checkout.payment_id
  // through GET /checkout/session, not the top-level (original) payment_id.
  async retryPayment(paymentId: string): Promise<RetryPaymentResponse> {
    const { data } = await paymentApiClient.post<ApiEnvelope<RetryPaymentResponse>>(
      `/payments/${paymentId}/retry`
    );
    return unwrap(data);
  },

  async listInvoices(): Promise<Invoice[]> {
    const { data } = await paymentApiClient.get<ApiEnvelope<Invoice[]>>("/invoices");
    return unwrap(data);
  },
};
