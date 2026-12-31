---
paths:
  - "tests/**/*.ts"
---

# Rules for writing specs

- Title format: `<ID> <expected behaviour in plain words> [@smoke] [@slow]`. Example:
  `PAY-003 declined card does not create an order`.
  `@slow` marks tests that wait on documented long asynchronous bounds (e.g. Medusa's 5 s webhook
  delay, `WEBHOOK_TIMING` in `src/flows/webhook-flow.ts`). They call `test.slow()`, are never tagged
  `@smoke`, and run on their own with `npm run test:slow`.
- One behaviour per test. Arrange with flows/fixtures, act once, assert the outcome.
- Assert on **business outcomes**, not just status codes: order created or not, amount in Stripe
  equals cart total, refund visible in Stripe.
- For payment tests, verify **both sides**: Medusa's response AND the Stripe PaymentIntent/Refund.
- Amounts: Medusa uses major units (12.5), Stripe uses minor units (1250). Convert with `toMinorUnits`.
- Each test creates its own cart/customer (`buildCustomer` makes unique emails). No shared state,
  no test order dependency. Tests must pass with `fullyParallel: true`.
- No `waitForTimeout`, no `force: true`, no `test.only`. Wait with web-first assertions or `expect.poll`.
  - The one exception: a bounded wait is allowed only for a **negative** asynchronous outcome
    ("nothing must happen", e.g. a forged webhook creates no order), where there is no event to wait for.
    The bound must be documented with its source (e.g. `WEBHOOK_TIMING`), and the wait must go through
    `expectHoldsFor` (no change allowed at any moment) or `expectSettledAfter` (settled state only) in
    `src/flows/assertions.ts`, never a bare sleep in a spec. Pair it with a control that shows the
    positive path acts within the same bound.
  - Positive outcomes ("the order appears") always use `expect.poll` or web-first assertions.
- Negative tests use the `raw*` client methods and assert the 4xx range or the exact code if documented.
- Data-driven cases (e.g. decline codes) loop over a typed table in `src/data/`.
