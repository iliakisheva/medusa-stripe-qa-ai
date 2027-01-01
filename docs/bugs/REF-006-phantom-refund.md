# [Payment / Stripe refund] A refund of 0.01 after a full refund returns 200 and records a refund that Stripe never made

| Field | Value |
|---|---|
| Test ID | REF-006 (variant `0.01`) |
| Severity | Major |
| Environment | Medusa 2.18.0 (@medusajs/medusa, payment, core-flows, utils, framework all 2.18.0), @medusajs/payment-stripe 2.18.0 with stripe-node 15.12.0 (default Stripe API version 2024-04-10; the provider sets no `apiVersion`), backend in Docker (node:22, Postgres 16, Redis 7), Stripe test mode, region currency EUR. Test repo commit d6bd992 + local changes |
| Found by | Automated test / AI triage (verified by a human: yes, 2026-12-31) |
| Status | Fixed upstream in Medusa v2.25.0 (medusajs/medusa#18245, PR #18246); still present in the 2.18.0 store under test. Test marked `test.fail()` until the store is upgraded |

## Steps to reproduce
1. Place an order with a Stripe test card, paying 20.00 EUR (`placePaidOrder`).
2. `POST /admin/payments/{payment_id}/capture`, which returns 200.
3. `POST /admin/payments/{payment_id}/refund` with `{"amount":20}`, which returns 200. Stripe now has one refund of 2000.
4. `POST /admin/payments/{payment_id}/refund` with `{"amount":0.01}`.

Automated: `npx playwright test -g "REF-006"`.

Expected failure point: the 4xx status assertion (`expect(res.status()).toBeGreaterThanOrEqual(400)`); during triage confirm results.json shows the failure there.

## Expected result
The step 4 request fails with a 4xx (400 `invalid_data`, as Medusa already returns when this request is
sent with no amount). Stripe and Medusa each keep exactly one refund, of 20.00.
Source: [test plan](../test-plan.md) row REF-006 and [test cases](../test-cases.md) "REF-006".

## Actual result
- Step 4 returns **200**:
  `{"payment":{"id":"pay_01MB75SPS4YEV5JGY2K2SRA1W3","amount":20,"captures":[{"id":"capt_01MB75SQ6MW5098SVXWYCSQ4TQ","amount":20}],"refunds":[{"id":"ref_01MB75SR4SC7ZHKS6ZADFVGRKY","amount":20},{"id":"ref_01MB75SSKZKF4TGH24DQFE3DBA","amount":0.01}]}}`
- Medusa order `order_01MB75SPB3HJQD5HQDQHBNQYWZ`: `paid_total` 20, `refunded_total` **20.01**,
  `transaction_total` **-0.01**, refund credit lines [20, **0.01**].
- Stripe `pi_3UssMrDjg76oMWF72CtHy09C` still has one refund, `re_3UssMrDjg76oMWF72a6mNaLJ`
  (2000, succeeded). The 0.01 refund exists only in Medusa.
- The backend logs no error for this request.

## Evidence
- Playwright trace: `test-results/capture-refund-Admin-captu-3461d-ll-refund-is-rejected-0-01--api/trace.zip`
- Report: `test-results/results.json`
- Stripe dashboard object: `pi_3UssMrDjg76oMWF72CtHy09C` / `ch_3UssMrDjg76oMWF72kJwjK6l` (test mode)

## Notes / suspected cause
- **Off-by-one in the over-refund check.** `@medusajs/payment/dist/services/payment-module.js:499` and
  `@medusajs/core-flows/dist/payment/workflows/refund-payment.js:32` reject only when
  `captured − (refunded + amount) < −epsilon`. For EUR the epsilon is 0.01
  (`@medusajs/utils/dist/totals/big-number.js:140-146`), so a remainder of exactly −0.01 passes.
  The refund row is created at `payment-module.js:502`.
- **The Stripe error is swallowed.** Stripe rejects a refund on a fully refunded charge with
  `charge_already_refunded`. `@medusajs/payment-stripe/dist/core/stripe-base.js:217-221` ignores that
  code and returns success, so the phantom refund is kept. (Stripe's response body is not logged;
  the conclusion follows from the code path: this branch returns success only on success or on
  `charge_already_refunded`, and Stripe holds a single refund.)
- **Impact.** Medusa's accounting no longer matches Stripe: `refunded_total` is greater than
  `paid_total`. No money actually moves. The over-refund is limited to one minor unit per payment
  (a further 0.01 gives a remainder of −0.02 and is rejected).
- **Suggested fix.** Compare `captured − refunded − amount < 0` with no tolerance (or round to the
  currency precision first). In the provider, check the charge's `amount_refunded` instead of
  assuming success on `charge_already_refunded`.
- **Upstream (checked 2026-12-31).** The off-by-one is already known and fixed:
  [medusajs/medusa#18245](https://github.com/medusajs/medusa/issues/18245) "A refund one minor unit over
  the captured amount is accepted", fixed by PR #18246 (`lt` → `lte` in the three guards), released in
  **v2.25.0**. This store runs 2.18.0 (installed by the medusa-starter-default template), so it still
  has the bug. Not re-reported (duplicate). The swallowed `charge_already_refunded` is still in
  `develop`; it is mentioned in [medusajs/medusa#18731](https://github.com/medusajs/medusa/issues/18731).
- **When to remove `test.fail()`:** after upgrading the app under test to Medusa ≥ 2.25.0, this test
  is expected to pass and will be reported as failing until the mark is removed.
