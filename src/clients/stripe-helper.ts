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
    throw new Error(`Expected Stripe to decline ${paymentMethod}, but confirmation succeeded`);
  }

  retrieve(paymentIntentId: string): Promise<Stripe.PaymentIntent> {
    return this.stripe.paymentIntents.retrieve(paymentIntentId, { expand: ['latest_charge'] });
  }

  async listRefunds(paymentIntentId: string): Promise<Stripe.Refund[]> {
    return (await this.stripe.refunds.list({ payment_intent: paymentIntentId })).data;
  }
}

/** Medusa stores major units (10.5), Stripe uses minor units (1050) for 2-decimal currencies. */
export function toMinorUnits(amount: number): number {
  return Math.round(amount * 100);
}
