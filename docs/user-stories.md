# User stories: Medusa checkout with Stripe

Stories of **EPIC-1: Shoppers can pay by card, and the store operator can capture and refund,
safely** (see the [project overview](project-overview.md)).

The behaviour this suite protects, written from the user's side. Each acceptance criterion
links to the test cases that check it ([test-cases.md](test-cases.md)). The test plan
([test-plan.md](test-plan.md)) says how and where they run.

Personas:
- **Shopper**: buys products in the online store and pays by card.
- **Store operator**: runs the shop in the Medusa admin; captures payments and issues refunds.

---

## US-1 Correct amount to pay
**As a** shopper, **I want** my cart total to be exactly the items plus shipping plus tax,
**so that** I am charged the right amount.

| # | Acceptance criterion | Tests |
|---|----------------------|-------|
| 1 | Given a cart with items and a shipping method, the item subtotal equals the sum of price × quantity | CART-001 |
| 2 | The cart subtotal equals the item subtotal plus the shipping subtotal | CART-001 |
| 3 | The cart total equals the subtotal plus tax (no promotions applied) | CART-001 |
| 4 | The amount and currency sent to Stripe equal the cart total and currency | PAY-002 |
| 5 | A product variant that doesn't exist cannot be added to the cart | CART-002 |
| 6 | The store refuses requests that don't carry the store's publishable API key | CART-003 |
| 7 | When the cart changes after payment has started, the old payment is cancelled and the new payment uses the new total | PAY-007, PAY-008, PAY-009 |

## US-2 Pay by card and get an order
**As a** shopper, **I want to** pay with my card and receive an order,
**so that** my purchase is confirmed.

| # | Acceptance criterion | Tests |
|---|----------------------|-------|
| 1 | Given a valid card, the payment is authorized (not yet charged) and an order is created for the cart total | PAY-001 |
| 2 | In the storefront, after paying with a valid card, I see the order confirmation page | UI-001 |

## US-3 No order without a valid payment
**As a** store operator, **I want** orders to be created only when the payment is authorized,
**so that** I never ship goods that were not paid for.

| # | Acceptance criterion | Tests |
|---|----------------------|-------|
| 1 | When the card is declined (generic decline, insufficient funds, expired card, wrong CVC), no order is created | PAY-003 |
| 2 | When the card needs 3D Secure and the shopper has not completed it, no order is created | PAY-004 |
| 3 | When the shopper never confirms the payment, completing the checkout creates no order | PAY-005 |
| 4 | In the storefront, a declined card shows a clear "declined" message and no confirmation page | UI-002 |

## US-4 No duplicate orders
**As a** shopper, **I want** a double click or retry on "Place order" to never create two orders,
**so that** I am not charged twice.

| # | Acceptance criterion | Tests |
|---|----------------------|-------|
| 1 | Completing the same cart a second time returns the same order or is rejected, never a new order | PAY-006 |

## US-5 Capture and refund
**As a** store operator, **I want** captures and refunds made in Medusa to really happen in Stripe,
**so that** the money matches what the admin shows.

| # | Acceptance criterion | Tests |
|---|----------------------|-------|
| 1 | Capturing an authorized payment charges the card in Stripe | REF-001 |
| 2 | A full refund creates one Stripe refund for the full amount | REF-001 |
| 3 | A partial refund creates one Stripe refund for exactly the requested amount | REF-002 |
| 4 | A refund larger than the captured amount is rejected, and nothing is refunded in Stripe | REF-003, REF-007 |
| 5 | Capturing twice charges the card only once | REF-004 |
| 6 | A refund before capture is rejected | REF-005 |
| 7 | Nothing more can be refunded after a full refund | REF-006 |

## US-6 A paid cart always becomes an order
**As a** store operator, **I want** Stripe's signed payment events to finish orders whose browser
checkout broke off, and forged events to be ignored, **so that** a shopper is never charged
without an order.

| # | Acceptance criterion | Tests |
|---|----------------------|-------|
| 1 | A validly signed "payment authorized" event for a paid cart completes it into one order | WH-001 |
| 2 | An event with a missing, wrong or expired signature, or a changed body, is ignored | WH-002 |
| 3 | A signed event cannot turn an unpaid payment into an order | WH-003 |
