// Razorpay Checkout.js is a plain <script> global (window.Razorpay), not an
// npm package — see docs/frontend-integration/08-payment-service.md. Minimal
// ambient typing for just the surface this app actually uses.
//
// Payment Service 2.0: BOTH checkout types (one-time order and recurring
// subscription) now open the same widget — order_id mode vs. subscription_id
// mode, mutually exclusive. handler's callback shape also differs per mode
// (razorpay_order_id vs. razorpay_subscription_id), matching whichever fields
// POST /checkout/verify expects.
export {};

declare global {
  interface RazorpayHandlerResponse {
    razorpay_payment_id: string;
    razorpay_signature: string;
    razorpay_order_id?: string;
    razorpay_subscription_id?: string;
  }

  type RazorpayCheckoutOptions = {
    key: string;
    name?: string;
    description?: string;
    handler: (response: RazorpayHandlerResponse) => void;
    modal?: { ondismiss?: () => void };
    theme?: { color?: string };
  } & (
    | { order_id: string; amount: number; currency: string; subscription_id?: never }
    | { subscription_id: string; order_id?: never; amount?: never; currency?: never }
  );

  interface RazorpayInstance {
    open: () => void;
  }

  interface Window {
    Razorpay: new (options: RazorpayCheckoutOptions) => RazorpayInstance;
  }
}
