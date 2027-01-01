# Upstream issue for medusajs/medusa: posted as [#18731](https://github.com/medusajs/medusa/issues/18731) on 2026-12-31

Form: "Bug report" (bug_report_v2.yml). Duplicate search repeated before posting: none found.
Related, already fixed upstream: #18245 / PR #18246 (refund guard allowed one minor unit over the
captured amount, fixed in v2.25.0). This draft covers only the part that is still in `develop`.

---

**Title:** [Bug]: payment-stripe: a refund that Stripe rejects is returned as 500 `unknown_error` instead of a 4xx with Stripe's message

### Package.json file
```json
"@medusajs/medusa": "2.18.0",
"@medusajs/payment-stripe": "2.18.0"
```
Reproduced at runtime on 2.18.0. The code paths below are unchanged on `develop` as of 2026-12-31
(`packages/modules/providers/payment-stripe/src/core/stripe-base.ts`, `refundPayment` and `buildError`).

### Node.js version
v22

### Database and its version
PostgreSQL 16

### Operating system name and version
Docker (node:22, Debian) on Windows 11

### Browser name
N/A (Admin API)

### What happended?
When Stripe rejects a refund, `refundPayment` in the Stripe provider wraps the Stripe error with
`buildError`. `buildError` returns a plain `Error` unless the original error is already a
`MedusaError`, and a Stripe error never is. The HTTP error handler maps an untyped error to
**500 `unknown_error`** and hides the message, so the admin gets "An unknown error occurred." for
what is a validation problem (the request was invalid), and a 500 suggests a retry.

On 2.18 this is reachable through the off-by-one fixed in #18246 (refund 20.01 on 20.00 captured).
On current versions the guard no longer lets that through, but any other Stripe rejection takes the
same path, for example a refund that exceeds what is left on the charge because part of it was
already refunded in the Stripe dashboard.

Related, in the same method: `charge_already_refunded` is swallowed and `refundPayment` returns
success, so Medusa records a refund without checking what Stripe actually holds. On 2.18, combined
with the off-by-one, this produced a refund that existed only in Medusa (refunded_total 20.01 vs
20.00 in Stripe). Mentioning it in case returning success without checking the charge's
`amount_refunded` is not intended.

### Expected behavior
A refund rejected by Stripe because of the request (Stripe `invalid_request_error`, e.g. amount
greater than the refundable amount) returns a 4xx (`invalid_data` / `not_allowed`) with Stripe's
message, e.g. "Refund amount (€20.01) is greater than charge amount (€20.00)". No refund is recorded.

### Actual behavior
```
POST /admin/payments/{id}/refund  {"amount": 20.01}   (20.00 captured, Medusa 2.18.0)
→ 500 {"code":"unknown_error","type":"unknown_error","message":"An unknown error occurred."}
```
Server log: `An error occurred in refundPayment: Refund amount (€20.01) is greater than charge amount (€20.00).`
The refund row is rolled back and Stripe has no refund, so data stays consistent; only the error
class and message are wrong.

Suggested fix: in `buildError` (or in `refundPayment`), map Stripe `invalid_request_error` /
`StripeInvalidRequestError` to `MedusaError(INVALID_DATA, …)` so it surfaces as 400 with the message.

### Link to reproduction repo
https://github.com/iliakisheva/medusa-stripe-qa-ai — test `REF-007` in `tests/api/capture-refund.spec.ts`
(Playwright, runs against a Docker Medusa 2.18 backend with Stripe test mode; see the README).
