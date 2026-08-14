import { apiRequest } from "@/services/interceptor";
import { env } from "@/config/env";
import {
  PlanCatalog,
  Plan,
  BillingStatus,
  CurrentPlan,
  Subscription,
  Payment,
  Invoice,
  CheckoutOrderInput,
  CheckoutResponse,
  CheckoutVerifyInput,
  CheckoutSession,
  ChangePlanInput,
  ChangePlanResponse,
  RetryPaymentResponse,
} from "@/types/payment";

const BASE = env.paymentApiUrl;

export const payment = {
  listPlans: () => apiRequest<PlanCatalog>(BASE, "/plans"),

  getPlan: (planId: string) => apiRequest<Plan>(BASE, `/plans/${planId}`),

  getCurrentPlan: () => apiRequest<CurrentPlan>(BASE, "/plans/current"),

  getBillingStatus: () => apiRequest<BillingStatus>(BASE, "/billing/status"),

  getSubscription: () => apiRequest<Subscription>(BASE, "/subscription"),

  cancelSubscription: (cancelAtPeriodEnd = true) =>
    apiRequest<Subscription>(BASE, "/subscription/cancel", {
      method: "POST",
      body: { cancel_at_period_end: cancelAtPeriodEnd },
    }),

  resumeSubscription: () => apiRequest<Subscription>(BASE, "/subscription/resume", { method: "POST" }),

  manualRenew: () => apiRequest<CheckoutResponse>(BASE, "/subscription/manual-renew", { method: "POST" }),

  changePlan: (input: ChangePlanInput) =>
    apiRequest<ChangePlanResponse>(BASE, "/subscription/change-plan", { method: "POST", body: input }),

  // Idempotency-Key: a UUID generated fresh per checkout attempt (per button click), not per plan —
  // the backend caches the response for 24h keyed by (user_id, idempotency_key), so a retried request
  // after a network blip returns the same checkout artifacts instead of double-charging. Without one,
  // the backend falls back to a plan-scoped key (a weaker, click-collision-only safety net).
  createCheckoutOrder: (input: CheckoutOrderInput, idempotencyKey: string) =>
    apiRequest<CheckoutResponse>(BASE, "/checkout/order", {
      method: "POST",
      body: input,
      headers: { "Idempotency-Key": idempotencyKey },
    }),

  verifyCheckout: (input: CheckoutVerifyInput) =>
    apiRequest<{ verified: boolean }>(BASE, "/checkout/verify", { method: "POST", body: input }),

  getCheckoutSession: (id: string) => apiRequest<CheckoutSession>(BASE, `/checkout/session/${id}`),

  listPayments: () => apiRequest<Payment[]>(BASE, "/payments"),

  retryPayment: (paymentId: string) =>
    apiRequest<RetryPaymentResponse>(BASE, `/payments/${paymentId}/retry`, { method: "POST" }),

  listInvoices: () => apiRequest<Invoice[]>(BASE, "/invoices"),
};
