import { test, expect } from '../../src/fixtures';
import type { StoreClient } from '../../src/clients/store-client';
import { toMinorUnits } from '../../src/clients/stripe-helper';
import { StripeTestPaymentMethods } from '../../src/data/stripe-test-cards';
import { webhookForgeries } from '../../src/data/webhook-forgeries';
import { expectHoldsFor, expectSettledAfter } from '../../src/flows/assertions';
import { WEBHOOK_TIMING } from '../../src/flows/webhook-flow';

// Medusa 2.18 answers 200 to every webhook and verifies the signature later, after a 5 s delay
// (see WEBHOOK_TIMING). These tests therefore assert the outcome (order or no order); the 200 only
// documents that behaviour. They wait for asynchronous processing with fixed, documented bounds
// (WEBHOOK_TIMING), so they are tagged @slow and use test.slow(). That is not a raised timeout
// hiding a failure: the bounds the assertions use stay the same.

async function completedAt(store: StoreClient, cartId: string): Promise<string | null> {
  return (await store.getCart(cartId)).completed_at ?? null;
}

test.describe('Stripe webhooks complete paid carts and ignore forged events', () => {
  test.beforeEach(() => {
    test.slow();
  });

  test('WH-001 signed "authorized" webhook turns a paid, uncompleted cart into an order @slow', async ({ checkout, store, stripe, admin, webhooks }) => {
    const cart = await checkout.cartReadyForPayment();
    const { paymentIntentId } = await checkout.startStripePayment(cart);
    // The shopper paid, but the browser never called "complete cart"
    expect((await stripe.confirm(paymentIntentId, StripeTestPaymentMethods.visaSuccess)).status).toBe('requires_capture');

    const res = await webhooks.send(await webhooks.signedAuthorizedEvent(paymentIntentId));
    expect(res.status()).toBe(200);

    await expect
      .poll(() => completedAt(store, cart.id), { timeout: WEBHOOK_TIMING.outcomeWithinMs, message: 'cart completed by the webhook' })
      .not.toBeNull();
    const orders = await admin.listOrdersByEmail(cart.email!);
    expect(orders).toHaveLength(1);
    expect(orders[0].total).toBe(cart.total);
    // complete-cart sets completed_at before it authorizes the payment (its last step), so only an
    // authorized payment on the order proves the completion went through and was not rolled back
    await expect.poll(async () => (await admin.getOrder(orders[0].id)).payment_status).toBe('authorized');
    // Stripe side: authorized, not captured (the "authorized" event must not take the money),
    // for exactly the order total in the order's currency
    const intent = await stripe.retrieve(paymentIntentId);
    expect(intent.status).toBe('requires_capture');
    expect(intent.amount).toBe(toMinorUnits(orders[0].total));
    expect(intent.currency).toBe(orders[0].currency_code.toLowerCase());
  });

  for (const { name, forgery } of webhookForgeries) {
    test(`WH-002 webhook with an invalid signature (${name}) is ignored @slow`, async ({ checkout, store, stripe, admin, webhooks }) => {
      const cart = await checkout.cartReadyForPayment();
      const { paymentIntentId } = await checkout.startStripePayment(cart);
      // Paid, so that only the signature check can stop the forged event from completing the cart
      expect((await stripe.confirm(paymentIntentId, StripeTestPaymentMethods.visaSuccess)).status).toBe('requires_capture');

      const res = await webhooks.send(await webhooks.forgedAuthorizedEvent(paymentIntentId, forgery));
      // By design in Medusa 2.18: 200 before the signature is checked
      expect(res.status()).toBe(200);

      await expectHoldsFor('cart must not be completed by a forged webhook', () => completedAt(store, cart.id), null, {
        durationMs: WEBHOOK_TIMING.quietPeriodMs,
      });
      expect(await admin.listOrdersByEmail(cart.email!)).toHaveLength(0);

      // Control: a correctly signed event for the same cart does complete it, so "nothing happened"
      // above was the signature check and not a broken webhook pipeline. The quiet window is not shorter
      // than the time a valid event needs (WEBHOOK_TIMING), so a wrongly accepted forged event would
      // have completed the cart inside it and cannot be mistaken for the control's effect.
      await webhooks.send(await webhooks.signedAuthorizedEvent(paymentIntentId));
      await expect
        .poll(() => completedAt(store, cart.id), { timeout: WEBHOOK_TIMING.outcomeWithinMs, message: 'control event completes the cart' })
        .not.toBeNull();
      expect(await admin.listOrdersByEmail(cart.email!)).toHaveLength(1);
    });
  }

  test('WH-003 signed "authorized" webhook for an unpaid PaymentIntent creates no order @slow', async ({ checkout, store, stripe, admin, webhooks }) => {
    const cart = await checkout.cartReadyForPayment();
    const { paymentIntentId } = await checkout.startStripePayment(cart);
    expect((await stripe.retrieve(paymentIntentId)).status).toBe('requires_payment_method');

    // Validly signed, but the PaymentIntent it carries was never paid
    const res = await webhooks.send(await webhooks.signedAuthorizedEvent(paymentIntentId));
    expect(res.status()).toBe(200);

    // The event is genuine, so Medusa does try to complete the cart: complete-cart creates the order,
    // fails to authorize the unpaid PaymentIntent and rolls the order back (observed: ~250 ms window
    // about 6 s after the hook). The requirement is the settled outcome, so it is checked after the bound.
    // No positive "processed" signal is checked here: a requires_payment_method PaymentIntent maps to
    // session status "pending" (payment-stripe 2.18 stripe-base.js getStatus), which is also the
    // session's status before the event, so nothing observable remains. The control below covers that.
    await expectSettledAfter('unpaid cart must not be completed', () => completedAt(store, cart.id), null, {
      durationMs: WEBHOOK_TIMING.quietPeriodMs,
    });
    expect(await admin.listOrdersByEmail(cart.email!)).toHaveLength(0);
    expect((await stripe.retrieve(paymentIntentId)).status).toBe('requires_payment_method');

    // Control: once the same PaymentIntent is paid, a signed event for the same cart completes it.
    // So "no order" above came from the failed authorization, not from an event that was never processed
    // (broken pipeline, webhook secret mismatch).
    expect((await stripe.confirm(paymentIntentId, StripeTestPaymentMethods.visaSuccess)).status).toBe('requires_capture');
    await webhooks.send(await webhooks.signedAuthorizedEvent(paymentIntentId));
    await expect
      .poll(() => completedAt(store, cart.id), { timeout: WEBHOOK_TIMING.outcomeWithinMs, message: 'control event completes the cart' })
      .not.toBeNull();
    expect(await admin.listOrdersByEmail(cart.email!)).toHaveLength(1);
  });
});
