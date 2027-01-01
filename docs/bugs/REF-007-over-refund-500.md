# [Payment / Stripe refund] Refunding one minor unit more than captured returns 500 unknown_error instead of 400

| Field | Value |
|---|---|
| Test ID | REF-007 |
| Severity | Minor |
| Environment | Same as [REF-006](REF-006-phantom-refund.md): Medusa 2.18.0, @medusajs/payment-stripe 2.18.0 (stripe-node 15.12.0, API 2024-04-10), Docker backend, Stripe test mode, EUR |
| Found by | Automated test / AI triage (verified by a human: yes, 2026-12-31) |
| Status | Trigger (off-by-one) fixed upstream in v2.25.0 (medusajs/medusa#18245); the 500 for Stripe-rejected refunds is still in `develop`, reported as [medusajs/medusa#18731](https://github.com/medusajs/medusa/issues/18731) (posted 2026-12-31; text in [upstream-issue-draft.md](upstream-issue-draft.md)). Test marked `test.fail()` |

## Steps to reproduce
1. Place an order with a Stripe test card, paying 20.00 EUR.
2. `POST /admin/payments/{payment_id}/capture`, which returns 200.
3. `POST /admin/payments/{payment_id}/refund` with `{"amount":20.01}`.

Automated: `npx playwright test -g "REF-007"`.

Expected failure point: the 4xx status assertion (`expect(res.status()).toBeLessThan(500)`); during triage confirm results.json shows the failure there.

## Expected result
A 4xx response, specifically 400 `invalid_data` ("You are not allowed to refund more than the
captured amount"), which Medusa already returns for an over-refund of +1.00 (REF-003). No refund in
Stripe and no refund record in Medusa. Source: [test plan](../test-plan.md) row REF-007,
[test cases](../test-cases.md) "REF-007", and `.claude/rules/test-writing.md` (negative tests assert 4xx).

## Actual result
- **500** `{"code":"unknown_error","type":"unknown_error","message":"An unknown error occurred."}`
- Backend log: `error: An error occurred in refundPayment: Refund amount (€20.01) is greater than charge amount (€20.00).`
  (stack: `stripe-base.ts:814` buildError, `stripe-base.ts:385` refundPayment, `payment-module.ts:1058` refundPaymentFromProvider_)
- Stripe `pi_3UssMyDjg76oMWF74nqe6GLW` has no refunds. Payment `pay_01MB75SXRA1KHVQB0RRW30101J` has
  no refunds and is still `captured` (the refund row was rolled back). Order
  `order_01MB75SXAARBG286ESJ8T8A5FP` is unchanged.

## Evidence
- Playwright trace: `test-results/capture-refund-Admin-captu-269ea-an-was-captured-is-rejected-api/trace.zip`
  (request body `{"amount":20.01}`, response body as above)
- Report: `test-results/results.json`
- Stripe dashboard object: `pi_3UssMyDjg76oMWF74nqe6GLW` / `ch_3UssMyDjg76oMWF74h66npDb` (test mode)

## Notes / suspected cause
- **Same off-by-one as [REF-006](REF-006-phantom-refund.md).** `payment-module.js:499` and
  `refund-payment.js:32` let a remainder of exactly −0.01 pass, so Medusa sends the refund to Stripe.
- **Stripe rejects it, and the error comes out as 500.** `stripe-base.js:219` wraps the Stripe error
  with `buildError` (`stripe-base.js:515-518`), which returns a plain `Error` with no MedusaError
  type. `payment-module.js:450-452` deletes the refund row and rethrows.
  `@medusajs/framework/dist/http/middlewares/error-handler.js:84-88` maps the untyped error to 500
  `unknown_error` and hides the message (`INVALID_DATA` maps to 400 at lines 69-72).
- **Impact.** Data stays consistent, but the client gets "server error", which suggests retrying an
  invalid request. The same kind of input gets 400 at +1.00 and 500 at +0.01. Any refund that Stripe
  rejects, not only this edge case, comes out as 500.
- **Suggested fix.** Fixing the off-by-one (REF-006) removes this case. Separately, `buildError` in
  payment-stripe should throw a typed `MedusaError` (INVALID_DATA / NOT_ALLOWED) for Stripe
  `invalid_request_error`.
