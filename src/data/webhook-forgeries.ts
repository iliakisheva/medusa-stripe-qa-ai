/**
 * Ways a webhook can fail Stripe signature verification (WH-002), used as a data-driven table.
 * Medusa verifies with stripe.webhooks.constructEvent and its default 300 s timestamp tolerance
 * (@medusajs/payment-stripe/dist/core/stripe-base.js, constructWebhookEvent).
 */
export const webhookForgeries = [
  { name: 'missing signature header', forgery: 'missingHeader' },
  { name: 'wrong signing secret', forgery: 'wrongSecret' },
  { name: 'body changed after signing', forgery: 'bodyChanged' },
  { name: 'expired timestamp', forgery: 'expiredTimestamp' },
] as const;

export type WebhookForgery = (typeof webhookForgeries)[number]['forgery'];

/** A test-only secret that is not the backend's. */
export const WRONG_WEBHOOK_SECRET = 'whsec_not_the_backend_secret';

/** Stripe's default signature tolerance is 300 s; 10 minutes old is clearly outside it. */
export const EXPIRED_SIGNATURE_AGE_SECONDS = 600;
