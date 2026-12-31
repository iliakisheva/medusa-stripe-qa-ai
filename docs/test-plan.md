# Test plan: Medusa v2 checkout with Stripe

Related documents: [project overview](project-overview.md) ·
[user stories](user-stories.md) (what is protected and why) ·
[test cases](test-cases.md) (steps and expected results per ID) ·
[AI workflow](ai-workflow.md) · [bug report template](bug-report-template.md).

## Scope
**System under test:** Medusa v2 backend (Store + Admin API), the Medusa Next.js Starter
storefront, and the Stripe payment provider (`pp_stripe_stripe`) in Stripe test mode.

**In scope:** cart totals that feed the payment amount, payment session creation, card
authorization (success, declines, 3D Secure), order creation, capture and refunds, plus the
storefront checkout UI.

**Out of scope (for now):** taxes per country, promotions, multi-currency, webhooks
(`/hooks/payment/stripe_stripe`), saved cards, performance, Medusa admin UI.

## Risks (highest first)
1. Customer is charged but no order is created, or an order is created without a valid payment.
2. Amount sent to Stripe differs from the cart total (units, rounding, shipping/tax missing).
3. Refunds are recorded in Medusa but not executed in Stripe, or vice versa; over-refunds.
4. Declined or 3DS-pending payments are treated as authorized.
5. Double submission creates duplicate orders or charges.

## Approach
- **API level first** (fast, stable): the Store API drives the checkout; payment confirmation is
  done server-side with Stripe test PaymentMethod tokens, which is what Stripe.js does in the browser.
  Every payment test checks **both** Medusa and Stripe.
- **UI level** for the critical path only, through Stripe Elements in the storefront.
- Test data: seeded Medusa catalog, a unique customer per test, Stripe test cards only.
- Techniques: equivalence partitioning (card outcomes), boundary values (refund amounts),
  state transitions (PaymentIntent lifecycle), negative testing (auth, invalid IDs).

## Test environment

### Application under test (external, not modified)
| Part | What it is | Where it runs |
|------|------------|---------------|
| Medusa backend 2.18 | Commerce server: Store API (shop), Admin API (operator), admin panel at `/app` | `localhost:9000`: Docker locally, natively in CI |
| Medusa Next.js Starter (Next.js 15) | The online shop customers click through | `localhost:8000`: Docker locally, natively in CI |
| Stripe (test mode) | Payment provider `pp_stripe_stripe`; sandbox "Medusa QA Portfolio" | Stripe's cloud; test keys only |

### Databases
| Database | Used for | Where it runs |
|----------|----------|---------------|
| PostgreSQL 16 | Medusa's main database: products, regions, carts, orders, payments, API keys, admin users. Seeded with Medusa's demo store. | Docker container `postgres` (port 5432) locally; GitHub Actions service in CI |
| Redis 7 | Medusa's login session store (admin/customer sessions) | Docker container `redis` (port 6379) locally; GitHub Actions service in CI |
| Stripe (not ours) | PaymentIntents and refunds live on Stripe's side; tests read them through the Stripe API to check both sides | Stripe test mode |

### Test tooling
| Tool | Role |
|------|------|
| Playwright + TypeScript | Test runner for API tests (HTTP) and UI tests (Chromium browser) |
| Stripe Node SDK (`stripe`) | Confirms PaymentIntents with test payment methods, reads PaymentIntents and refunds |
| ESLint, `tsc` | Lint and typecheck; must pass before any change is done |
| dotenv | Loads local settings from `.env` (never committed) |
| Docker Desktop + WSL 2, Docker Compose | Runs Postgres, Redis, Medusa and the storefront locally (`npm run app:up`, `npm run storefront:up`) |
| GitHub Actions | CI: jobs `api-tests` and `ui-tests` on every push and pull request |
| Claude Code | AI agents and commands for plan → write → review → triage (see [AI workflow](ai-workflow.md)) |

## Test cases

Summary table; full steps are in [test-cases.md](test-cases.md).

| ID | Title | Level | Technique | Priority | Expected result |
|----|-------|-------|-----------|----------|-----------------|
| CART-001 | Cart total equals items + shipping + tax | API | Calculation | P1 | item_subtotal = Σ unit_price×qty; subtotal = item_subtotal + shipping_subtotal; total = subtotal + tax_total |
| CART-002 | Unknown variant is rejected | API | Negative | P2 | 4xx, no line item |
| CART-003 | Store API needs a publishable key | API | Negative / security | P2 | 400 without `x-publishable-api-key` |
| PAY-001 | Successful card payment creates an order | API | Happy path | P1 | PI `requires_capture`; cart completes to order with cart total |
| PAY-002 | PaymentIntent amount/currency match cart | API | Calculation | P1 | PI amount = total in minor units; currency matches; manual capture |
| PAY-003 | Declined cards do not create an order | API | Equivalence partitions (4 decline codes) | P1 | Stripe returns decline code; complete returns cart + error |
| PAY-004 | 3DS card is not authorized without customer action | API | State transition | P1 | PI `requires_action`; no order |
| PAY-005 | Completing without confirming payment fails | API | Negative / state | P1 | No order |
| PAY-006 | Completing the same cart twice gives no second order | API | Idempotency | P1 | Same order id or rejected |
| REF-001 | Capture then full refund reach Stripe | API | Happy path | P1 | PI `succeeded`; one Stripe refund = payment amount |
| REF-002 | Partial refund refunds only the requested amount | API | Boundary (½ amount) | P2 | One Stripe refund for the partial amount |
| REF-003 | Over-refund is rejected | API | Boundary (amount + 1) | P1 | Request fails; no refund in Stripe |
| UI-001 | Customer pays with a valid card in the storefront | UI | End-to-end | P1 | Order confirmation page shown |
| UI-002 | Declined card shows an error in the storefront | UI | Negative | P2 | "Declined" error message shown; no confirmation |

## Backlog (next candidates for `/plan-tests`)
- Webhook: `payment_intent.succeeded` with a valid/invalid signature.
- Cart changed after the payment session was created: is the PI amount updated?
- Capture twice, refund before capture, refund after full refund.
- 3DS challenge completed in the UI (Stripe test modal).

## Entry / exit criteria
- **Entry:** backend healthy, seed data present, Stripe test key valid (global setup checks this).
- **Exit:** all P1 tests pass; any failure is triaged and either fixed or filed as a bug.
