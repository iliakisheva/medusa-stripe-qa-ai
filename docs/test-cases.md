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
