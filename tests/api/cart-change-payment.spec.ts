import { test, expect } from '../../src/fixtures';
import { toMinorUnits } from '../../src/clients/stripe-helper';
import { PROVIDERS } from '../../src/config/env';
import { quantityChanges } from '../../src/data/cart-changes';
import { StripeTestPaymentMethods } from '../../src/data/stripe-test-cards';
import { expectOrderCreated } from '../../src/flows/assertions';

// Changing a line item runs refresh-payment-collection-for-cart (Medusa 2.18, @medusajs/core-flows):
// when the cart total no longer equals the collection amount, it deletes all payment sessions
// (the Stripe provider cancels their PaymentIntents) and sets the collection amount to the new total.
test.describe('Cart changes after the payment session started', () => {
  for (const change of quantityChanges) {
    test(`PAY-007 changing quantity ${change.name} cancels the old PaymentIntent`, async ({ checkout, store, stripe }) => {
      const cart = await checkout.cartReadyForPayment(change.from);
      const { paymentIntentId } = await checkout.startStripePayment(cart);

      const updated = await store.updateLineItem(cart.id, cart.items[0].id, change.to);

      expect(updated.items[0].quantity).toBe(change.to);
      expect(updated.total).not.toBe(cart.total);
      expect((await stripe.retrieve(paymentIntentId)).status).toBe('canceled');
      expect(updated.payment_collection?.amount).toBe(updated.total);
      const stripeSessions = (updated.payment_collection?.payment_sessions ?? []).filter(
        (s) => s.provider_id === PROVIDERS.stripe,
      );
      expect(stripeSessions).toHaveLength(0);
    });
  }

  test('PAY-008 cart changed before payment confirmation cannot be completed or paid at the old amount', async ({ checkout, store, stripe, admin }) => {
    const cart = await checkout.cartReadyForPayment(1);
    const { paymentIntentId } = await checkout.startStripePayment(cart);
    await store.updateLineItem(cart.id, cart.items[0].id, 2);

    // The browser could still hold the old client secret: confirming the cancelled PaymentIntent must fail
    const error = await stripe.confirmExpectingError(paymentIntentId, StripeTestPaymentMethods.visaSuccess);
    expect(error.code).toBe('payment_intent_unexpected_state');
    expect((await stripe.retrieve(paymentIntentId)).status).toBe('canceled');

    const result = await store.completeCart(cart.id);
    expect(result.type).toBe('cart');
    expect(await admin.listOrdersByEmail(cart.email!)).toHaveLength(0);
  });

  test('PAY-008 cart changed after payment authorization releases the hold and creates no order', async ({ checkout, store, stripe, admin }) => {
    const cart = await checkout.cartReadyForPayment(1);
    const { paymentIntentId } = await checkout.startStripePayment(cart);
    const authorized = await stripe.confirm(paymentIntentId, StripeTestPaymentMethods.visaSuccess);
    expect(authorized.status).toBe('requires_capture');

    await store.updateLineItem(cart.id, cart.items[0].id, 2);

    const intent = await stripe.retrieve(paymentIntentId);
    expect(intent.status).toBe('canceled');
    // Hold released: nothing is capturable and nothing was charged
    expect(intent.amount_capturable).toBe(0);
    expect(intent.amount_received).toBe(0);

    const result = await store.completeCart(cart.id);
    expect(result.type).toBe('cart');
    expect(await admin.listOrdersByEmail(cart.email!)).toHaveLength(0);
  });

  test('PAY-009 new payment session after a cart change charges the new total', async ({ checkout, store, stripe }) => {
    const cart = await checkout.cartReadyForPayment(1);
    const first = await checkout.startStripePayment(cart);
    const updated = await store.updateLineItem(cart.id, cart.items[0].id, 2);

    const second = await checkout.startStripeSession(updated, first.collection.id);

    expect(second.paymentIntentId).not.toBe(first.paymentIntentId);
    const intent = await stripe.retrieve(second.paymentIntentId);
    expect(intent.amount).toBe(toMinorUnits(updated.total));
    expect(intent.currency).toBe(updated.currency_code.toLowerCase());

    const confirmed = await stripe.confirm(second.paymentIntentId, StripeTestPaymentMethods.visaSuccess);
    expect(confirmed.status).toBe('requires_capture');
    const order = expectOrderCreated(await store.completeCart(cart.id));
    expect(order.total).toBe(updated.total);
  });
});
