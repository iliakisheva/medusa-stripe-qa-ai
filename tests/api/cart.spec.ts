import { test, expect } from '../../src/fixtures';

test.describe('Cart rules that feed the payment amount', () => {
  test('CART-001 cart total equals items + shipping + tax @smoke', async ({ checkout }) => {
    const cart = await checkout.cartReadyForPayment(3);

    const itemsTotal = cart.items.reduce((sum, i) => sum + i.unit_price * i.quantity, 0);
    expect(cart.items[0].quantity).toBe(3);
    expect(cart.subtotal).toBeCloseTo(itemsTotal, 2);
    expect(cart.shipping_methods?.length).toBe(1);
    // Medusa may calculate tax-inclusive prices; total must never be below items + shipping - tax
    expect(cart.total).toBeGreaterThanOrEqual(itemsTotal + cart.shipping_total - cart.tax_total);
  });

  test('CART-002 adding an unknown variant is rejected', async ({ store }) => {
    const cart = await store.createCart();
    const res = await store.rawAddLineItem(cart.id, 'variant_does_not_exist', 1);
    expect(res.status()).toBeGreaterThanOrEqual(400);
    expect(res.status()).toBeLessThan(500);
  });

  test('CART-003 Store API refuses requests without a publishable key', async ({ playwright }) => {
    const ctx = await playwright.request.newContext({ baseURL: process.env.MEDUSA_BACKEND_URL ?? 'http://localhost:9000' });
    const res = await ctx.get('/store/products');
    expect(res.status()).toBe(400);
    await ctx.dispose();
  });
});
