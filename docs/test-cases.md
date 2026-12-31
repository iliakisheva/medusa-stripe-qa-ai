# Test cases: Medusa checkout with Stripe

Detailed steps for every test ID in [test-plan.md](test-plan.md), which stays the source of
truth for the IDs. Each case names the user story it covers ([user-stories.md](user-stories.md)).
The automated version of each case has the same ID in its Playwright test title.

## Shared setup

**Before all tests (global setup)**
1. The Medusa backend answers `GET /health`.
2. The Stripe key is a test-mode key (`sk_test_...`); the run stops otherwise.
3. Log in to the Admin API, read the store's publishable API key, find the region that
   contains the storefront country (`dk`) and enable Stripe and manual payment on it.

**"Cart ready for payment"** (used by most cases)
1. Pick the first product variant that has a price in the region.
2. Create a cart in the region and add the variant (quantity 1 unless the case says otherwise).
3. Add a unique test customer: email `qa+<random>@example.com`, address in Copenhagen, DK.
4. Add the first available shipping option.

**"Stripe payment started"**
1. Create a payment collection for the cart.
2. Start a payment session with the provider `pp_stripe_stripe`.
3. Check the session holds a Stripe PaymentIntent id (`pi_...`).

**Test data**: Stripe test payment methods and card numbers only, from
`src/data/stripe-test-cards.ts` (source: https://docs.stripe.com/testing).

---

## Cart

### CART-001 Cart total equals items + shipping + tax
- **Story:** US-1 · **Level:** API · **Priority:** P1 · **Technique:** calculation
- **Preconditions:** cart ready for payment, with **quantity 3**.
- **Steps:** read the cart returned after adding the shipping method.
- **Expected:**
  1. Quantity of the line item is 3; exactly one shipping method.
  2. `item_subtotal` = Σ unit_price × quantity.
  3. `shipping_subtotal` = the shipping method's amount.
  4. `subtotal` = `item_subtotal` + `shipping_subtotal`.
  5. `total` = `subtotal` + `tax_total`.

### CART-002 Unknown variant is rejected
- **Story:** US-1 · **Level:** API · **Priority:** P2 · **Technique:** negative
- **Preconditions:** an empty cart.
- **Steps:** add the line item `variant_does_not_exist`, quantity 1.
- **Expected:** a 4xx response (400–499); no server error.

### CART-003 Store API needs a publishable key
- **Story:** US-1 · **Level:** API · **Priority:** P2 · **Technique:** negative / security
- **Steps:** `GET /store/products` without the `x-publishable-api-key` header.
- **Expected:** status 400.

## Payment

### PAY-001 Successful card payment creates an order
- **Story:** US-2 · **Level:** API · **Priority:** P1 · **Technique:** happy path
- **Preconditions:** cart ready for payment; Stripe payment started.
- **Steps:**
  1. Confirm the PaymentIntent in Stripe with `pm_card_visa`.
  2. Complete the cart.
- **Expected:**
  1. Stripe: PaymentIntent status `requires_capture` (authorized, not charged yet).
  2. Medusa: the cart completes to an order; order total and currency equal the cart's.

### PAY-002 PaymentIntent amount and currency match the cart
- **Story:** US-1 · **Level:** API · **Priority:** P1 · **Technique:** calculation
- **Preconditions:** cart ready for payment with **quantity 2**; Stripe payment started.
- **Steps:** read the PaymentIntent from Stripe.
- **Expected:** amount = cart total in minor units (e.g. €12.50 → 1250); currency = cart currency;
  `capture_method` = `manual`.

### PAY-003 Declined cards do not create an order
- **Story:** US-3 · **Level:** API · **Priority:** P1 · **Technique:** equivalence partitions
- **Runs 4 times**, once per decline type:

  | Variant | Stripe test payment method | Expected decline code |
  |---------|----------------------------|-----------------------|
  | generic decline | `pm_card_chargeDeclined` | `generic_decline` |
  | insufficient funds | `pm_card_chargeDeclinedInsufficientFunds` | `insufficient_funds` |
  | expired card | `pm_card_chargeDeclinedExpiredCard` | `expired_card` |
  | incorrect CVC | `pm_card_chargeDeclinedIncorrectCvc` | `incorrect_cvc` |

- **Preconditions:** cart ready for payment; Stripe payment started.
- **Steps:**
  1. Confirm the PaymentIntent with the variant's payment method.
  2. Complete the cart.
- **Expected:**
  1. Stripe: a `StripeCardError` with the expected decline code.
  2. Medusa: completing returns the cart (type `cart`), not an order.

### PAY-004 3D Secure card is not authorized without customer action
- **Story:** US-3 · **Level:** API · **Priority:** P1 · **Technique:** state transition
- **Preconditions:** cart ready for payment; Stripe payment started.
- **Steps:**
  1. Confirm the PaymentIntent with `pm_card_threeDSecure2Required` (no 3DS challenge done).
  2. Complete the cart.
- **Expected:** Stripe status `requires_action`; completing returns the cart, no order.

### PAY-005 Completing without confirming the payment fails
- **Story:** US-3 · **Level:** API · **Priority:** P1 · **Technique:** negative / state
- **Preconditions:** cart ready for payment; Stripe payment started.
- **Steps:** complete the cart without confirming the PaymentIntent.
- **Expected:** completing returns the cart, no order.

### PAY-006 Completing the same cart twice gives no second order
- **Story:** US-4 · **Level:** API · **Priority:** P1 · **Technique:** idempotency
- **Preconditions:** cart ready for payment; Stripe payment started; confirmed with `pm_card_visa`.
- **Steps:**
  1. Complete the cart (an order is created).
  2. Complete the same cart again.
- **Expected:** the second call returns the same order id, or no order. Never a different order.

### PAY-007 Changing quantity after the payment session started cancels the old PaymentIntent
- **Story:** US-1 · **Level:** API · **Priority:** P1 · **Technique:** state transition / equivalence partitions
- **Runs 2 times**, once per direction of the change:

  | Variant | Quantity before | Quantity after |
  |---------|-----------------|----------------|
  | 1 to 2 (total goes up) | 1 | 2 |
  | 2 to 1 (total goes down) | 2 | 1 |

- **Preconditions:** cart ready for payment with the variant's "before" quantity; Stripe payment started.
- **Steps:** change the line item's quantity (`POST /store/carts/:id/line-items/:line_id`).
- **Expected:**
  1. Medusa: the line item has the new quantity and the cart total changed.
  2. Stripe: the old PaymentIntent is `canceled`.
  3. Medusa: the payment collection amount equals the new cart total, and no Stripe payment
     session is left on it.

### PAY-008 Cart cannot be completed or charged at the old amount after a change
- **Story:** US-1 · **Level:** API · **Priority:** P1 · **Technique:** negative / state transition
- **Runs 2 times**:
  - **Unconfirmed:** cart ready for payment (quantity 1); Stripe payment started; quantity changed
    to 2; then confirm the **old** PaymentIntent with `pm_card_visa` (the browser could still hold
    its client secret); complete the cart.
  - **Authorized:** cart ready for payment (quantity 1); Stripe payment started; confirmed with
    `pm_card_visa` (PaymentIntent `requires_capture`); quantity changed to 2; complete the cart.
- **Expected:**
  1. Unconfirmed: Stripe rejects the confirmation with `payment_intent_unexpected_state`; the
     PaymentIntent is `canceled`.
  2. Authorized: the PaymentIntent is `canceled`, `amount_capturable` = 0 and `amount_received` = 0
     (the hold is released, nothing was charged).
  3. Both: completing returns the cart (type `cart`), and no order exists for the customer's email.

### PAY-009 New payment session after a cart change charges the new total
- **Story:** US-1 · **Level:** API · **Priority:** P1 · **Technique:** calculation
- **Preconditions:** cart ready for payment (quantity 1); Stripe payment started; quantity changed to 2.
- **Steps:**
  1. Start a new Stripe payment session on the same payment collection.
  2. Confirm the new PaymentIntent with `pm_card_visa`.
  3. Complete the cart.
- **Expected:**
  1. Stripe: a new PaymentIntent id (not the old one); its amount = new cart total in minor
     units; currency = cart currency; after confirmation status `requires_capture`.
  2. Medusa: the order total equals the new cart total.

## Capture and refund

Shared precondition for REF cases: **"paid order"**: PAY-001's steps, then read the order and
its payment through the Admin API.

### REF-001 Capture then full refund reach Stripe
- **Story:** US-5 · **Level:** API · **Priority:** P1 · **Technique:** happy path
- **Steps:**
  1. Capture the payment in the Admin API.
  2. Refund the full payment amount.
- **Expected:**
  1. Stripe: PaymentIntent becomes `succeeded` after the capture (polled until it does).
  2. Stripe: exactly one refund, for the full amount in minor units.

### REF-002 Partial refund refunds only the requested amount
- **Story:** US-5 · **Level:** API · **Priority:** P2 · **Technique:** boundary value (½ amount)
- **Steps:**
  1. Capture the payment.
  2. Refund half the amount (rounded to cents).
- **Expected:** Stripe has exactly one refund, for that half amount.

### REF-003 Over-refund is rejected
- **Story:** US-5 · **Level:** API · **Priority:** P1 · **Technique:** boundary value (amount + 1)
- **Steps:**
  1. Capture the payment.
  2. Ask Medusa to refund the amount + 1.
- **Expected:** Medusa rejects the request; Stripe has **no** refund.

### REF-004 Capturing twice charges once
- **Story:** US-5 · **Level:** API · **Priority:** P2 · **Technique:** state transition
- **Steps:**
  1. Capture the payment.
  2. Capture the same payment again.
- **Expected:**
  1. Medusa: the second capture also answers 2xx (no-op); the payment has exactly one capture,
     for the payment amount.
  2. Stripe: the PaymentIntent is `succeeded` and `amount_received` = payment amount in minor units.

### REF-005 Refund before capture is rejected
- **Story:** US-5 · **Level:** API · **Priority:** P1 · **Technique:** state transition / negative
- **Runs 2 times**: refund with the full payment amount, and refund with **no amount** (Medusa
  then uses the full amount).
- **Steps:**
  1. Do not capture. Ask Medusa to refund the payment (variant's amount).
  2. Capture the payment.
- **Expected:**
  1. The refund request fails with a 4xx response.
  2. Stripe: no refund; the PaymentIntent is still `requires_capture`. Medusa: no refund record.
  3. The capture still works: the PaymentIntent becomes `succeeded`.

### REF-006 Refund after a full refund is rejected
- **Story:** US-5 · **Level:** API · **Priority:** P1 · **Technique:** boundary value (1 minor unit after full refund)
- **Runs 2 times**: second refund of **0.01**, and second refund with **no amount**.
- **Steps:**
  1. Capture the payment.
  2. Refund the full payment amount.
  3. Ask Medusa for another refund (variant's amount).
- **Expected:**
  1. The second refund request fails with a 4xx response.
  2. Stripe: exactly one refund, for the full amount in minor units.
  3. Medusa: exactly one refund record, for the full amount.

### REF-007 Smallest over-refund (amount + 0.01) is rejected
- **Story:** US-5 · **Level:** API · **Priority:** P2 · **Technique:** boundary value (amount + 1 minor unit)
- **Steps:**
  1. Capture the payment.
  2. Ask Medusa to refund the payment amount + 0.01 (one minor unit more than was captured).
- **Expected:**
  1. The request fails with a 4xx response.
  2. Stripe: no refund. Medusa: no refund record.

## Webhooks

Medusa's Stripe webhook is `POST /hooks/payment/stripe_stripe`. Medusa 2.18 queues the event and
answers 200 **before** checking the signature, then processes it after a 5 s delay. These cases
therefore check the outcome (order or no order), not the HTTP status.

Shared steps for WH cases:
- **"Authorized event"**: read the PaymentIntent from Stripe and wrap it as the `data.object` of a
  `payment_intent.amount_capturable_updated` event (Medusa maps it to "authorized" and completes
  the linked cart). Its `metadata.session_id`, set by Medusa, links it to the payment session.
  `payment_intent.succeeded` is not used: it would make Medusa capture the payment.
- **"Signed"**: sign the exact JSON string the Stripe way (`stripe-signature` header,
  `stripe.webhooks.generateTestHeaderString`) with the backend's webhook secret
  (env `STRIPE_WEBHOOK_SECRET`, default `whsec_local`), and send it byte for byte.
- **Timing bounds**: a valid event must complete the cart within **15 s**; "nothing happens" is
  checked over **15 s** (three times the processing delay). The two bounds are equal on purpose: a
  wrongly accepted event would act inside the quiet window. Measured on the Docker backend: a valid
  event completes the cart 6.0–6.35 s after the hook (6 carts in parallel), so 15 s is about 2.4x that.

These tests are tagged `@slow` (each waits up to 15–30 s) and are not part of `@smoke`.

### WH-001 Signed "authorized" webhook turns a paid, uncompleted cart into an order
- **Story:** US-6 · **Level:** API · **Priority:** P1 · **Technique:** state transition
- **Preconditions:** cart ready for payment; Stripe payment started; confirmed with `pm_card_visa`
  (PaymentIntent `requires_capture`); the cart is **not** completed (the browser stopped here).
- **Steps:** send a signed authorized event for the PaymentIntent.
- **Expected:**
  1. The hook answers 200.
  2. Within 15 s the cart is completed (`completed_at` set).
  3. Exactly one order exists for the customer's email; its total equals the cart total, and its
     payment status becomes `authorized`.
  4. Stripe: the PaymentIntent is still `requires_capture` (authorized, not captured); its amount
     equals the order total in minor units and its currency equals the order currency (lowercase).

### WH-002 Webhook with an invalid signature is ignored
- **Story:** US-6 · **Level:** API · **Priority:** P1 · **Technique:** equivalence partitions / security
- **Runs 4 times**, once per way the signature check must fail:

  | Variant | How the event is delivered |
  |---------|----------------------------|
  | missing signature header | no `stripe-signature` header |
  | wrong signing secret | signed with a secret that is not the backend's |
  | body changed after signing | signed correctly, then `amount_capturable` changed in the body |
  | expired timestamp | signed correctly with a timestamp 10 minutes old (Stripe's tolerance is 5 minutes) |

- **Preconditions:** as WH-001 (paid, uncompleted cart; the confirm result is `requires_capture`).
- **Steps:**
  1. Send the authorized event in the variant's forged form.
  2. Watch the cart for 15 s.
  3. Control: send a correctly signed authorized event for the same PaymentIntent.
- **Expected:**
  1. The hook answers 200 (by design in Medusa 2.18).
  2. During the whole 15 s the cart stays uncompleted; afterwards no order exists for the email.
  3. Control: within 15 s the cart is completed and exactly one order exists. This proves the
     forged event was rejected by the signature check, not lost by a broken webhook pipeline.

### WH-003 Signed "authorized" webhook for an unpaid PaymentIntent creates no order
- **Story:** US-6 · **Level:** API · **Priority:** P1 · **Technique:** negative / security
- **Preconditions:** cart ready for payment; Stripe payment started; **not** confirmed
  (PaymentIntent `requires_payment_method`).
- **Steps:**
  1. Send a correctly signed authorized event for the unpaid PaymentIntent; wait 15 s.
  2. Control: confirm the same PaymentIntent with `pm_card_visa`, then send a correctly signed
     authorized event for the same cart again.
- **Expected:**
  1. The hook answers 200.
  2. After 15 s (settled state; a transient, rolled-back order is accepted): the cart is not
     completed; no order exists for the customer's email.
  3. Stripe: the PaymentIntent is still `requires_payment_method`.
  4. Control: the confirm result is `requires_capture`; within 15 s the cart is completed and exactly
     one order exists. This proves the first event was processed and rejected by the failed
     authorization, not lost by a broken webhook pipeline or a secret mismatch.
- **Note:** Medusa does try to complete the cart. Its complete-cart workflow creates the order
  first and authorizes the payment last, so for about 250 ms (around 6 s after the hook) an order
  and `completed_at` exist, and then the workflow's compensation removes them. The case checks the
  settled outcome, not every moment.
- **order.placed for the transient order (verified in the Medusa 2.18 source, not observed at runtime):**
  it is not delivered to subscribers. complete-cart emits `order.placed` with the workflow's
  `eventGroupId`, so the event bus only stages it (`event-bus-redis` / `event-bus-local` `emit`).
  The webhook path runs complete-cart as its own top-level workflow (`complete-cart-after-payment`
  step, `workflowEngine.run` with no parent context), so the release hook is attached; when the
  transaction ends FAILED or REVERTED it calls `clearGroupedEvents` instead of `releaseGroupedEvents`
  (`@medusajs/workflows-sdk` dist/helper/workflow-export.js, `attachOnFinishReleaseEvents`).
  So no order confirmation should go out for the rolled-back order. Not checked by a test (there is
  no subscriber to observe).

## Storefront (UI)

Shared precondition for UI cases: in the storefront, open the first product, choose its
first variant and add it to the cart.

### UI-001 Customer pays with a valid card in the storefront
- **Story:** US-2 · **Level:** UI (Chromium) · **Priority:** P1 · **Technique:** end to end
- **Steps:**
  1. Open checkout; fill the address form with a unique test customer (country DK).
  2. Choose the first delivery option.
  3. Choose "Credit card"; in the Stripe card field type `4242 4242 4242 4242`,
     expiry `12/34`, CVC `123`, ZIP `12345`; continue to review.
  4. Click "Place order".
- **Expected:** within 30 s the order confirmation page (`/order/<id>/confirmed`) is shown.

### UI-002 Declined card shows an error in the storefront
- **Story:** US-3 · **Level:** UI (Chromium) · **Priority:** P2 · **Technique:** negative
- **Steps:** as UI-001, but with the card `4000 0000 0000 0002` (always declined).
- **Expected:** within 30 s a payment error containing "declined" is shown, and the page is
  not the order confirmation page.
