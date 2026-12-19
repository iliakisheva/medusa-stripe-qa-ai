import { test, expect } from '../../src/fixtures';
import { toMinorUnits } from '../../src/clients/stripe-helper';
import { declineScenarios, StripeTestPaymentMethods } from '../../src/data/stripe-test-cards';
import { expectOrderCreated, orderIdOf } from '../../src/flows/assertions';

test.describe('Stripe checkout via Store API', () => {
  test('PAY-001 successful card payment creates an order with authorized payment @smoke', async ({ checkout, store, stripe }) => {
    const cart = await checkout.cartReadyForPayment();
    const { paymentIntentId } = await checkout.startStripePayment(cart);

    const intent = await stripe.confirm(paymentIntentId, StripeTestPaymentMethods.visaSuccess);
    // Medusa creates PaymentIntents with manual capture by default: authorized, not yet captured
    expect(intent.status).toBe('requires_capture');

    const order = expectOrderCreated(await store.completeCart(cart.id));
    expect(order.total).toBe(cart.total);
    expect(order.currency_code).toBe(cart.currency_code);
  });

  test('PAY-002 PaymentIntent amount and currency match the cart total @smoke', async ({ checkout, stripe }) => {
    const cart = await checkout.cartReadyForPayment(2);
    const { paymentIntentId } = await checkout.startStripePayment(cart);

    const intent = await stripe.retrieve(paymentIntentId);
    expect(intent.amount).toBe(toMinorUnits(cart.total));
    expect(intent.currency).toBe(cart.currency_code.toLowerCase());
    expect(intent.capture_method).toBe('manual');
  });

  for (const scenario of declineScenarios) {
    test(`PAY-003 declined card (${scenario.name}) does not create an order`, async ({ checkout, store, stripe }) => {
      const cart = await checkout.cartReadyForPayment();
      const { paymentIntentId } = await checkout.startStripePayment(cart);

      const error = await stripe.confirmExpectingError(paymentIntentId, scenario.paymentMethod);
      expect(error.type).toBe('StripeCardError');
      expect(error.decline_code ?? error.code).toBe(scenario.declineCode);

      const result = await store.completeCart(cart.id);
      expect(result.type).toBe('cart');
    });
  }

  test('PAY-004 card requiring 3D Secure is not authorized without customer action', async ({ checkout, store, stripe }) => {
    const cart = await checkout.cartReadyForPayment();
    const { paymentIntentId } = await checkout.startStripePayment(cart);

    const intent = await stripe.confirm(paymentIntentId, StripeTestPaymentMethods.threeDSecureRequired);
    expect(intent.status).toBe('requires_action');

    const result = await store.completeCart(cart.id);
    expect(result.type).toBe('cart');
  });

  test('PAY-005 completing a cart without confirming the payment does not create an order', async ({ checkout, store }) => {
    const cart = await checkout.cartReadyForPayment();
    await checkout.startStripePayment(cart);

    const result = await store.completeCart(cart.id);
    expect(result.type).toBe('cart');
  });

  test('PAY-006 completing the same cart twice does not create a second order', async ({ checkout, store, stripe }) => {
    const cart = await checkout.cartReadyForPayment();
    const { paymentIntentId } = await checkout.startStripePayment(cart);
    await stripe.confirm(paymentIntentId, StripeTestPaymentMethods.visaSuccess);

    const firstOrder = expectOrderCreated(await store.completeCart(cart.id));

    const second = await store.completeCart(cart.id);
    // Either Medusa returns the same order (idempotent) or rejects the call: never a new order
    expect([firstOrder.id, undefined]).toContain(orderIdOf(second));
  });
});
