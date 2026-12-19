import { expect, type FrameLocator, type Page } from '@playwright/test';
import { env } from '../config/env';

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
    await this.page.getByTestId('radio-button').filter({ hasText: /stripe|card/i }).first().click();
    await this.cardFrame.locator('[name="cardnumber"]').fill(cardNumber);
    await this.cardFrame.locator('[name="exp-date"]').fill('12/34');
    await this.cardFrame.locator('[name="cvc"]').fill('123');
    await this.page.getByTestId('submit-payment-button').click();
  }

  async placeOrder(): Promise<void> {
    await this.page.getByTestId('submit-order-button').click();
  }

  async expectOrderConfirmed(): Promise<void> {
    await expect(this.page).toHaveURL(/\/order\/[^/]+\/confirmed/, { timeout: 30_000 });
    await expect(this.page.getByTestId('order-complete-container')).toBeVisible();
  }

  async expectPaymentError(): Promise<void> {
    await expect(this.page.getByTestId('payment-error-message').or(this.page.getByTestId('error-message'))).toBeVisible();
  }
}
