import { test, expect } from '../../src/fixtures';
import { fromMinorUnits, toMinorUnits } from '../../src/clients/stripe-helper';
import { refundAfterFullRefundVariants, refundBeforeCaptureVariants } from '../../src/data/refund-variants';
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

  test('REF-004 capturing twice charges the card once', async ({ checkout, store, stripe, admin }) => {
    const { payment, paymentIntentId } = await placePaidOrder({ checkout, store, stripe, admin });
    await admin.capturePayment(payment.id);

    // capturePayment asserts a 2xx: Medusa treats an already captured payment as a no-op
    await admin.capturePayment(payment.id);

    const captured = await admin.getPayment(payment.id);
    expect(captured.captures?.map((c) => c.amount)).toEqual([payment.amount]);
    await expect.poll(async () => (await stripe.retrieve(paymentIntentId)).status).toBe('succeeded');
    expect((await stripe.retrieve(paymentIntentId)).amount_received).toBe(toMinorUnits(payment.amount));
  });

  for (const variant of refundBeforeCaptureVariants) {
    test(`REF-005 refund before capture is rejected (${variant.name})`, async ({ checkout, store, stripe, admin }) => {
      const { payment, paymentIntentId } = await placePaidOrder({ checkout, store, stripe, admin });

      const res = await admin.rawRefundPayment(payment.id, variant.sendFullAmount ? payment.amount : undefined);

      expect(res.status(), await res.text()).toBeGreaterThanOrEqual(400);
      expect(res.status()).toBeLessThan(500);
      expect(await stripe.listRefunds(paymentIntentId)).toHaveLength(0);
      expect((await stripe.retrieve(paymentIntentId)).status).toBe('requires_capture');
      expect((await admin.getPayment(payment.id)).refunds ?? []).toHaveLength(0);

      // The rejected refund must not break the payment: it can still be captured
      await admin.capturePayment(payment.id);
      await expect.poll(async () => (await stripe.retrieve(paymentIntentId)).status).toBe('succeeded');
    });
  }

  for (const variant of refundAfterFullRefundVariants) {
    test(`REF-006 refund after a full refund is rejected (${variant.name})`, async ({ checkout, store, stripe, admin }) => {
      // Known Medusa 2.18 bug: the assertions below describe the correct behaviour and stay unchanged.
      // test.fail() expects them to fail; once Medusa is fixed this test is reported as failing,
      // which is the signal to remove this line and close the bug report.
      // test.fail() passes on ANY failure, including one in the shared setup (placePaidOrder, capture,
      // full refund). That setup is covered by sibling tests that must pass: REF-002, REF-003 and
      // REF-006 (no amount). The expected failure point is the 4xx status assertion (see the bug report).
      test.fail(!!variant.knownBug, `Known bug: ${variant.knownBug}`);
      const { payment, paymentIntentId } = await placePaidOrder({ checkout, store, stripe, admin });
      await admin.capturePayment(payment.id);
      await admin.refundPayment(payment.id, payment.amount);

      const res = await admin.rawRefundPayment(payment.id, variant.amount);

      expect(res.status(), await res.text()).toBeGreaterThanOrEqual(400);
      expect(res.status()).toBeLessThan(500);
      expect((await stripe.listRefunds(paymentIntentId)).map((r) => r.amount)).toEqual([toMinorUnits(payment.amount)]);
      expect((await admin.getPayment(payment.id)).refunds?.map((r) => r.amount)).toEqual([payment.amount]);
    });
  }

  test('REF-007 refunding one cent more than was captured is rejected', async ({ checkout, store, stripe, admin }) => {
    // Known Medusa 2.18 bug (same root cause as REF-006); assertions unchanged, see the REF-006 note.
    // test.fail() passes on any failure; the shared setup (placePaidOrder, capture) is covered by the
    // passing sibling tests REF-002, REF-003 and REF-006 (no amount). Expected failure point: toBeLessThan(500).
    test.fail(true, 'Known bug: docs/bugs/REF-007-over-refund-500.md');
    const { payment, paymentIntentId } = await placePaidOrder({ checkout, store, stripe, admin });
    await admin.capturePayment(payment.id);

    const oneCentOver = fromMinorUnits(toMinorUnits(payment.amount) + 1);
    const res = await admin.rawRefundPayment(payment.id, oneCentOver);

    expect(res.status(), await res.text()).toBeGreaterThanOrEqual(400);
    expect(res.status()).toBeLessThan(500);
    expect(await stripe.listRefunds(paymentIntentId)).toHaveLength(0);
    expect((await admin.getPayment(payment.id)).refunds ?? []).toHaveLength(0);
  });
});
