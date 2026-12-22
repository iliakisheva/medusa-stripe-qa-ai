import { expect, type FrameLocator, type Page } from '@playwright/test';
import { env } from '../config/env';

/**
 * Time allowed for "Place order" to come back from Stripe (confirmCardPayment, then cart
 * completion). The outcome — confirmation page or decline message — only renders after that
 * round trip, which took over 5 s (the default expect timeout) when the full suite runs in
 * parallel against Stripe test mode. Used for both outcomes so they wait the same way.
 */
const PLACE_ORDER_TIMEOUT = 30_000;

/**
 * Checkout of the Medusa Next.js Starter storefront (address -> delivery -> payment -> review).
 * Stripe Elements renders the card form inside a cross-origin iframe, so card
 * fields are reached through a FrameLocator.
 */
export class CheckoutPage {
  constructor(private readonly page: Page) {}

  async open(): Promise<void> {
    await this.page.goto(`/${env.storefrontCountry}/checkout?step=address`);
  }

  async fillAddress(customer: { email: string; firstName: string; lastName: string; address: string; city: string; postalCode: string }): Promise<void> {
    await this.page.getByTestId('shipping-first-name-input').fill(customer.firstName);
    await this.page.getByTestId('shipping-last-name-input').fill(customer.lastName);
    await this.page.getByTestId('shipping-address-input').fill(customer.address);
    await this.page.getByTestId('shipping-postal-code-input').fill(customer.postalCode);
    await this.page.getByTestId('shipping-city-input').fill(customer.city);
    await this.page.getByTestId('shipping-country-select').selectOption(env.storefrontCountry);
    await this.page.getByTestId('shipping-email-input').fill(customer.email);
    await this.page.getByTestId('submit-address-button').click();
  }

  async chooseFirstDelivery(): Promise<void> {
    await this.page.getByTestId('delivery-option-radio').first().click();
    await this.page.getByTestId('submit-delivery-option-button').click();
  }

  private get cardFrame(): FrameLocator {
    return this.page.frameLocator('iframe[title*="Secure card"], iframe[name^="__privateStripeFrame"]').first();
  }

  async payWithCard(cardNumber: string): Promise<void> {
    // The whole payment option row is the radio (headlessui, role="radio") and holds the title,
    // e.g. "Credit card" for pp_stripe_stripe (storefront src/lib/constants.tsx). The test ID
    // 'radio-button' sits only on the small dot inside it, which contains no text.
    await this.page.getByRole('radio').filter({ hasText: 'Credit card' }).click();
    await this.cardFrame.locator('[name="cardnumber"]').fill(cardNumber);
    await this.cardFrame.locator('[name="exp-date"]').fill('12/34');
    await this.cardFrame.locator('[name="cvc"]').fill('123');
    // The starter's CardElement keeps Stripe's postal code field (seen in the UI-001 run on
    // 2026-12-22); without it the card is incomplete and "Continue to review" stays disabled.
    // Stripe test cards are US cards, so a 5-digit ZIP is valid.
    await this.cardFrame.locator('[name="postal"]').fill('12345');
    await this.page.getByTestId('submit-payment-button').click();
  }

  async placeOrder(): Promise<void> {
    await this.page.getByTestId('submit-order-button').click();
  }

  async expectOrderConfirmed(): Promise<void> {
    await expect(this.page).toHaveURL(/\/order\/[^/]+\/confirmed/, { timeout: PLACE_ORDER_TIMEOUT });
    await expect(this.page.getByTestId('order-complete-container')).toBeVisible();
  }

  async expectPaymentError(): Promise<void> {
    // The Stripe payment button shows Stripe's error.message under this test ID
    // (storefront src/modules/checkout/components/payment-button/index.tsx).
    await expect(this.page.getByTestId('stripe-payment-error-message')).toContainText(/declined/i, {
      timeout: PLACE_ORDER_TIMEOUT,
    });
    await expect(this.page).not.toHaveURL(/\/order\/[^/]+\/confirmed/);
  }
}
