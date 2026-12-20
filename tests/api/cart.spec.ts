import { test, expect } from '../../src/fixtures';

test.describe('Cart rules that feed the payment amount', () => {
  test('CART-001 cart total equals items + shipping + tax @smoke', async ({ checkout }) => {
    const cart = await checkout.cartReadyForPayment(3);

    // Medusa v2 totals (packages/core/utils/src/totals/cart/index.ts):
    //   subtotal = item_subtotal + shipping_subtotal
    //   total    = subtotal + tax_total - discount_subtotal - credit_line_total
    // `subtotal` therefore includes shipping; the items-only figure is `item_subtotal`.
    expect(cart.items[0].quantity).toBe(3);
    expect(cart.shipping_methods?.length).toBe(1);

    // ASSUMPTION: seeded prices are tax-exclusive, so item_subtotal = Σ unit_price × qty and
    // shipping_subtotal = the shipping method amount. CI run 50544575791 supports this
    // (subtotal exceeded Σ unit_price × qty by exactly the shipping amount, 10).
    const itemsTotal = cart.items.reduce((sum, i) => sum + i.unit_price * i.quantity, 0);
    expect(cart.item_subtotal).toBeCloseTo(itemsTotal, 2);
    expect(cart.shipping_subtotal).toBeCloseTo(cart.shipping_methods![0].amount, 2);
    expect(cart.subtotal).toBeCloseTo(cart.item_subtotal + cart.shipping_subtotal, 2);

    // No promotions or credit lines are applied in this cart, so total is subtotal + tax.
    expect(cart.total).toBeCloseTo(cart.subtotal + cart.tax_total, 2);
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
