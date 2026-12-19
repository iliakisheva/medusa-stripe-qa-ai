import { expect, type Locator, type Page } from '@playwright/test';
import { env } from '../config/env';

/**
 * Product page of the Medusa Next.js Starter storefront.
 * Selectors use the starter's data-testid attributes; verify them against
 * the storefront version you run (see docs/ai-workflow.md, "Verify AI output").
 */
export class ProductPage {
  readonly addToCartButton: Locator;
  readonly cartLink: Locator;

  constructor(private readonly page: Page) {
    this.addToCartButton = page.getByTestId('add-product-button');
    this.cartLink = page.getByTestId('nav-cart-link');
  }

  async open(handle: string): Promise<void> {
    await this.page.goto(`/${env.storefrontCountry}/products/${handle}`);
  }

  /** Picks the first option value of every option group (size, color...) so the variant is resolved. */
  async selectFirstVariant(): Promise<void> {
    const groups = this.page.getByTestId('product-options');
    const count = await groups.count();
    for (let i = 0; i < count; i++) {
      await groups.nth(i).getByTestId('option-button').first().click();
    }
  }

  async addToCart(): Promise<void> {
    await expect(this.addToCartButton).toBeEnabled();
    await this.addToCartButton.click();
    await expect(this.cartLink).toContainText('(1)');
  }
}
