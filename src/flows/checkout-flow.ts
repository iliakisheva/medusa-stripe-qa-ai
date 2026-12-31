import { expect } from '@playwright/test';
import { StoreClient } from '../clients/store-client';
import type { Cart, PaymentCollection, PaymentSession } from '../clients/types';
import { env, PROVIDERS } from '../config/env';
import { buildCustomer } from '../data/customers';

export interface StripeCheckout {
  cart: Cart;
  collection: PaymentCollection;
  session: PaymentSession;
  paymentIntentId: string;
}

/**
 * Business-level steps of a checkout, built on the Store API.
 * Tests call these instead of repeating 6 HTTP calls each.
 */
export class CheckoutFlow {
  constructor(private readonly store: StoreClient) {}

  /** Cart with 1 item, customer email/address and a shipping method: ready for payment. */
  async cartReadyForPayment(quantity = 1): Promise<Cart> {
    const products = await this.store.listProducts();
    const variant = products.flatMap((p) => p.variants).find((v) => v.calculated_price);
    expect(variant, 'Seed data must contain at least one priced variant').toBeDefined();

    let cart = await this.store.createCart();
    cart = await this.store.addLineItem(cart.id, variant!.id, quantity);
    cart = await this.store.updateCart(cart.id, buildCustomer(env.storefrontCountry));

    const options = await this.store.listShippingOptions(cart.id);
    expect(options.length, 'Region must have at least one shipping option').toBeGreaterThan(0);
    return this.store.addShippingMethod(cart.id, options[0].id);
  }

  /** Creates the payment collection and a Stripe session (PaymentIntent) for the cart. */
  async startStripePayment(cart: Cart): Promise<StripeCheckout> {
    const created = await this.store.createPaymentCollection(cart.id);
    return this.startStripeSession(cart, created.id);
  }

  /** Starts a new Stripe session on an existing payment collection, e.g. after a cart change deleted the old one. */
  async startStripeSession(cart: Cart, collectionId: string): Promise<StripeCheckout> {
    const collection = await this.store.initPaymentSession(collectionId, PROVIDERS.stripe);
    const session = collection.payment_sessions.find((s) => s.provider_id === PROVIDERS.stripe);
    expect(session, 'Stripe payment session should be created').toBeDefined();
    expect(session!.data.id, 'Session data should hold a Stripe PaymentIntent id').toMatch(/^pi_/);
    return { cart, collection, session: session!, paymentIntentId: session!.data.id! };
  }
}
