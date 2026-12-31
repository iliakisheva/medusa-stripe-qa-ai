import type { APIResponse } from '@playwright/test';
import type { HooksClient } from '../clients/hooks-client';
import type { StripeHelper } from '../clients/stripe-helper';
import { EXPIRED_SIGNATURE_AGE_SECONDS, WRONG_WEBHOOK_SECRET, type WebhookForgery } from '../data/webhook-forgeries';

/**
 * Timing of Medusa's webhook processing. The hook emits the event with `delay: webhook_delay || 5000`
 * (@medusajs/medusa/dist/api/hooks/payment/[provider]/route.js, Medusa 2.18); our medusa-config sets
 * no webhook_delay, so processing starts about 5 s after the request.
 */
export const WEBHOOK_TIMING = {
  processingDelayMs: 5_000,
  /**
   * Upper bound for a valid event to complete the cart: 5 s delay + the complete-cart workflow.
   * Measured against the Docker backend (2026-12-31, 6 carts in parallel): 6.0-6.35 s from sending
   * the hook to `completed_at` being set. 15 s is about 2.4x the measured value (10 s on top of the delay).
   */
  outcomeWithinMs: 15_000,
  /**
   * How long "nothing happens" is watched. It must be at least outcomeWithinMs: a genuine event is
   * processed within outcomeWithinMs, so a forged event that was wrongly accepted would show up within
   * this window too, and the control event sent afterwards cannot hide it. Same value, so that
   * "nothing within 15 s" and "a valid event acts within 15 s" are the same bound.
   */
  quietPeriodMs: 15_000,
} as const;

/**
 * "Payment authorized" in Stripe terms. Medusa maps it to PaymentActions.AUTHORIZED, which runs
 * process-payment-workflow and completes the linked cart (@medusajs/core-flows, Medusa 2.18).
 * payment_intent.succeeded is NOT used: it maps to SUCCESSFUL, which would capture the payment.
 */
const AUTHORIZED_EVENT = 'payment_intent.amount_capturable_updated';

export interface WebhookDelivery {
  payload: string;
  /** undefined = no stripe-signature header */
  signature?: string;
}

/** Builds Stripe webhook deliveries for a PaymentIntent and sends them to Medusa's hook. */
export class WebhookFlow {
  constructor(
    private readonly stripe: StripeHelper,
    private readonly hooks: HooksClient,
  ) {}

  /** Correctly signed "authorized" event for the PaymentIntent's current state in Stripe. */
  async signedAuthorizedEvent(paymentIntentId: string): Promise<WebhookDelivery> {
    const payload = await this.stripe.buildPaymentIntentEvent(paymentIntentId, AUTHORIZED_EVENT);
    return { payload, signature: this.stripe.signWebhookPayload(payload) };
  }

  /** The same event, delivered so that signature verification must fail. */
  async forgedAuthorizedEvent(paymentIntentId: string, forgery: WebhookForgery): Promise<WebhookDelivery> {
    const payload = await this.stripe.buildPaymentIntentEvent(paymentIntentId, AUTHORIZED_EVENT);
    switch (forgery) {
      case 'missingHeader':
        return { payload };
      case 'wrongSecret':
        return { payload, signature: this.stripe.signWebhookPayload(payload, { secret: WRONG_WEBHOOK_SECRET }) };
      case 'bodyChanged': {
        // Signed correctly, then the amount is changed in transit
        const signature = this.stripe.signWebhookPayload(payload);
        const event = JSON.parse(payload) as { data: { object: { amount_capturable: number } } };
        event.data.object.amount_capturable += 100;
        return { payload: JSON.stringify(event), signature };
      }
      case 'expiredTimestamp': {
        const timestamp = Math.floor(Date.now() / 1000) - EXPIRED_SIGNATURE_AGE_SECONDS;
        return { payload, signature: this.stripe.signWebhookPayload(payload, { timestamp }) };
      }
    }
  }

  send(delivery: WebhookDelivery): Promise<APIResponse> {
    return this.hooks.rawPostStripeWebhook(delivery.payload, delivery.signature);
  }
}
