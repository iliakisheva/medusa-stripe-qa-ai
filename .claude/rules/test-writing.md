---
paths:
  - "tests/**/*.ts"
---

# Rules for writing specs

- Title format: `<ID> <expected behaviour in plain words> [@smoke]`. Example:
  `PAY-003 declined card does not create an order`.
- One behaviour per test. Arrange with flows/fixtures, act once, assert the outcome.
- Assert on **business outcomes**, not just status codes: order created or not, amount in Stripe
  equals cart total, refund visible in Stripe.
- For payment tests, verify **both sides**: Medusa's response AND the Stripe PaymentIntent/Refund.
- Amounts: Medusa uses major units (12.5), Stripe uses minor units (1250). Convert with `toMinorUnits`.
- Each test creates its own cart/customer (`buildCustomer` makes unique emails). No shared state,
  no test order dependency. Tests must pass with `fullyParallel: true`.
- No `waitForTimeout`, no `force: true`, no `test.only`. Wait with web-first assertions or `expect.poll`.
- Negative tests use the `raw*` client methods and assert the 4xx range or the exact code if documented.
- Data-driven cases (e.g. decline codes) loop over a typed table in `src/data/`.
