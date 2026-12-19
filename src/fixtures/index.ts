import { test as base } from '@playwright/test';
import { AdminClient } from '../clients/admin-client';
import { StoreClient } from '../clients/store-client';
import { StripeHelper } from '../clients/stripe-helper';
import { env } from '../config/env';
import { CheckoutFlow } from '../flows/checkout-flow';
import { CheckoutPage } from '../pages/checkout-page';
import { ProductPage } from '../pages/product-page';

interface Fixtures {
  store: StoreClient;
  admin: AdminClient;
  stripe: StripeHelper;
  checkout: CheckoutFlow;
  productPage: ProductPage;
  checkoutPage: CheckoutPage;
}

export const test = base.extend<Fixtures>({
  store: async ({ playwright }, use) => {
    const ctx = await playwright.request.newContext({ baseURL: env.backendUrl });
    await use(new StoreClient(ctx));
    await ctx.dispose();
  },
  admin: async ({ playwright }, use) => {
    const ctx = await playwright.request.newContext({ baseURL: env.backendUrl });
    const admin = new AdminClient(ctx);
    await admin.login(env.adminEmail, env.adminPassword);
    await use(admin);
    await ctx.dispose();
  },
  // eslint-disable-next-line no-empty-pattern
  stripe: async ({}, use) => {
    await use(new StripeHelper());
  },
  checkout: async ({ store }, use) => {
    await use(new CheckoutFlow(store));
  },
  productPage: async ({ page }, use) => {
    await use(new ProductPage(page));
  },
  checkoutPage: async ({ page }, use) => {
    await use(new CheckoutPage(page));
  },
});

export { expect } from '@playwright/test';
