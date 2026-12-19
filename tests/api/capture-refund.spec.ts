import { test, expect } from '../../src/fixtures';
import { toMinorUnits } from '../../src/clients/stripe-helper';
import { placePaidOrder } from '../../src/flows/order-flow';

test.describe('Admin capture and refund reach Stripe', () => {
  test('REF-001 capture then full refund are reflected in Stripe @smoke', async ({ checkout, store, stripe, admin }) => {
    const { payment, paymentIntentId } = await placePaidOrder({ checkout, store, stripe, admin });

    await admin.capturePayment(payment.id);
    await expect.poll(async () => (await stripe.retrieve(paymentIntentId)).status).toBe('succeeded');

    await admin.refundPayment(payment.id, payment.amount);
    const refunds = await stripe.listRefunds(paymentIntentId);
    expect(refunds).toHaveLength(1);
    expect(refunds[0].amount).toBe(toMinorUnits(payment.amount));
  });

  test('REF-002 partial refund refunds only the requested amount', async ({ checkout, store, stripe, admin }) => {
    const { payment, paymentIntentId } = await placePaidOrder({ checkout, store, stripe, admin });
    await admin.capturePayment(payment.id);

    const partial = Math.round((payment.amount / 2) * 100) / 100;
    await admin.refundPayment(payment.id, partial);

    const refunds = await stripe.listRefunds(paymentIntentId);
    expect(refunds.map((r) => r.amount)).toEqual([toMinorUnits(partial)]);
  });

  test('REF-003 refunding more than was captured is rejected', async ({ checkout, store, stripe, admin }) => {
    const { payment, paymentIntentId } = await placePaidOrder({ checkout, store, stripe, admin });
    await admin.capturePayment(payment.id);

    const res = await admin.rawRefundPayment(payment.id, payment.amount + 1);
    expect(res.ok()).toBeFalsy();
    expect(await stripe.listRefunds(paymentIntentId)).toHaveLength(0);
  });
});
