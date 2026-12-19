import { expect } from '@playwright/test';
import type { AdminClient } from '../clients/admin-client';
import type { StoreClient } from '../clients/store-client';
import type { StripeHelper } from '../clients/stripe-helper';
import type { Order, Payment } from '../clients/types';
import { StripeTestPaymentMethods } from '../data/stripe-test-cards';
import type { CheckoutFlow } from './checkout-flow';

export interface PaidOrder {
  order: Order;
  payment: Payment;
  paymentIntentId: string;
}

/** Places an order paid with a successful Stripe test card and loads its payment via Admin API. */
export async function placePaidOrder(deps: {
  checkout: CheckoutFlow;
  store: StoreClient;
  stripe: StripeHelper;
  admin: AdminClient;
}): Promise<PaidOrder> {
  const cart = await deps.checkout.cartReadyForPayment();
  const { paymentIntentId } = await deps.checkout.startStripePayment(cart);
  await deps.stripe.confirm(paymentIntentId, StripeTestPaymentMethods.visaSuccess);

  const result = await deps.store.completeCart(cart.id);
  if (result.type !== 'order') throw new Error(`Order not created: ${JSON.stringify(result.error)}`);

  const order = await deps.admin.getOrder(result.order.id);
  const payment = order.payment_collections?.[0]?.payments?.[0];
  expect(payment, 'Order should have one payment').toBeDefined();
  return { order, payment: payment!, paymentIntentId };
}
