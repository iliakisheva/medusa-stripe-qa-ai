import { test } from '../../src/fixtures';
import { buildCustomer } from '../../src/data/customers';
import { StripeTestCardNumbers } from '../../src/data/stripe-test-cards';
import { env } from '../../src/config/env';

test.describe('Storefront checkout with Stripe Elements', () => {
  test.beforeEach(async ({ store, productPage }) => {
    const [product] = await store.listProducts(1);
    await productPage.open(product.handle);
    await productPage.selectFirstVariant();
    await productPage.addToCart();
  });

  function customer() {
    const c = buildCustomer(env.storefrontCountry);
    return {
      email: c.email,
      firstName: c.shipping_address.first_name,
      lastName: c.shipping_address.last_name,
      address: c.shipping_address.address_1,
      city: c.shipping_address.city,
      postalCode: c.shipping_address.postal_code,
    };
  }

  test('UI-001 customer pays with a valid card and sees the order confirmation @smoke', async ({ checkoutPage }) => {
    await checkoutPage.open();
    await checkoutPage.fillAddress(customer());
    await checkoutPage.chooseFirstDelivery();
    await checkoutPage.payWithCard(StripeTestCardNumbers.visaSuccess);
    await checkoutPage.placeOrder();
    await checkoutPage.expectOrderConfirmed();
  });

  test('UI-002 declined card shows an error and no order is placed', async ({ checkoutPage }) => {
    await checkoutPage.open();
    await checkoutPage.fillAddress(customer());
    await checkoutPage.chooseFirstDelivery();
    await checkoutPage.payWithCard(StripeTestCardNumbers.genericDecline);
    await checkoutPage.placeOrder();
    await checkoutPage.expectPaymentError();
  });
});
