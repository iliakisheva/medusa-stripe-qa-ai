import { randomUUID } from 'node:crypto';
import Stripe from 'stripe';
import { env } from '../config/env';

/**
 * Talks to Stripe directly (test mode only) to do what the browser would do:
 * confirm a PaymentIntent with a test payment method. Also used to verify
 * the provider side of the integration (amount, currency, capture state).
 */
export class StripeHelper {
  private readonly stripe = new Stripe(env.stripeSecretKey);

  async confirm(paymentIntentId: string, paymentMethod: string): Promise<Stripe.PaymentIntent> {
    return this.stripe.paymentIntents.confirm(paymentIntentId, {
      payment_method: paymentMethod,
      return_url: 'https://example.com/checkout/return',
    });
  }

  /** Confirms and returns the Stripe error instead of throwing, for decline tests. */
  async confirmExpectingError(paymentIntentId: string, paymentMethod: string): Promise<Stripe.errors.StripeError> {
    try {
      await this.confirm(paymentIntentId, paymentMethod);
    } catch (err) {
      if (err instanceof Stripe.errors.StripeError) return err;
      throw err;
    }
    throw new Error(`Expected Stripe to reject confirming ${paymentIntentId} with ${paymentMethod}, but it succeeded`);
  }

  retrieve(paymentIntentId: string): Promise<Stripe.PaymentIntent> {
    return this.stripe.paymentIntents.retrieve(paymentIntentId, { expand: ['latest_charge'] });
  }

  async listRefunds(paymentIntentId: string): Promise<Stripe.Refund[]> {
    return (await this.stripe.refunds.list({ payment_intent: paymentIntentId })).data;
  }

  /**
   * JSON body of a Stripe event of `type` whose data.object is the PaymentIntent as Stripe holds it
   * right now. This is what Stripe would deliver; the event itself is not sent by Stripe.
   * The PaymentIntent's metadata.session_id (set by Medusa) links it to the payment session.
   */
  async buildPaymentIntentEvent(paymentIntentId: string, type: Stripe.Event.Type): Promise<string> {
    const intent = await this.stripe.paymentIntents.retrieve(paymentIntentId);
    return JSON.stringify({
      id: `evt_test_${randomUUID().replace(/-/g, '')}`,
      object: 'event',
      type,
      created: Math.floor(Date.now() / 1000),
      livemode: false,
      pending_webhooks: 0,
      request: { id: null, idempotency_key: null },
      data: { object: intent },
    });
  }

  /**
   * `stripe-signature` header for `payload`, made the way Stripe signs webhooks.
   * Defaults to the backend's webhook secret and the current time; tests override them to forge events.
   */
  signWebhookPayload(payload: string, opts: { secret?: string; timestamp?: number } = {}): string {
    return this.stripe.webhooks.generateTestHeaderString({
      payload,
      secret: opts.secret ?? env.stripeWebhookSecret,
      timestamp: opts.timestamp,
    });
  }
}

/** Medusa stores major units (10.5), Stripe uses minor units (1050) for 2-decimal currencies. */
export function toMinorUnits(amount: number): number {
  return Math.round(amount * 100);
}

/**
 * Inverse of toMinorUnits: Stripe minor units (2001) to Medusa major units (20.01).
 * Same assumption: a 2-decimal currency such as EUR (the test region's currency); not valid for
 * zero-decimal (JPY) or 3-decimal (KWD) currencies.
 */
export function fromMinorUnits(minor: number): number {
  return Math.round(minor) / 100;
}
