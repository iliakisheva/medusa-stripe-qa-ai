import { APIRequestContext, APIResponse, expect } from '@playwright/test';
import { env } from '../config/env';
import type { Cart, CompleteCartResult, PaymentCollection, Product, ShippingOption } from './types';

/**
 * Thin wrapper over the Medusa v2 Store API.
 * Every /store request needs the publishable API key header.
 * Methods return parsed bodies and assert the status, so tests read as business steps.
 * Use the raw* methods for negative tests that need to inspect error responses.
 */
export class StoreClient {
  constructor(private readonly request: APIRequestContext) {}

  private get headers() {
    return { 'x-publishable-api-key': env.publishableKey };
  }

  private async ok<T>(res: APIResponse): Promise<T> {
    expect(res.ok(), `${res.url()} -> ${res.status()}: ${await res.text()}`).toBeTruthy();
    return (await res.json()) as T;
  }

  async listProducts(limit = 5): Promise<Product[]> {
    const res = await this.request.get('/store/products', {
      headers: this.headers,
      params: { region_id: env.regionId, limit, fields: '*variants.calculated_price' },
    });
    return (await this.ok<{ products: Product[] }>(res)).products;
  }

  async createCart(): Promise<Cart> {
    const res = await this.request.post('/store/carts', {
      headers: this.headers,
      data: { region_id: env.regionId },
    });
    return (await this.ok<{ cart: Cart }>(res)).cart;
  }

  async getCart(cartId: string): Promise<Cart> {
    const res = await this.request.get(`/store/carts/${cartId}`, { headers: this.headers });
    return (await this.ok<{ cart: Cart }>(res)).cart;
  }

  rawAddLineItem(cartId: string, variantId: string, quantity: number): Promise<APIResponse> {
    return this.request.post(`/store/carts/${cartId}/line-items`, {
      headers: this.headers,
      data: { variant_id: variantId, quantity },
    });
  }

  async addLineItem(cartId: string, variantId: string, quantity = 1): Promise<Cart> {
    return (await this.ok<{ cart: Cart }>(await this.rawAddLineItem(cartId, variantId, quantity))).cart;
  }

  /**
   * Changes a line item's quantity. In Medusa 2.18 this runs refresh-payment-collection-for-cart,
   * which deletes the cart's payment sessions (cancelling their PaymentIntents) when the total changes.
   */
  async updateLineItem(cartId: string, lineItemId: string, quantity: number): Promise<Cart> {
    const res = await this.request.post(`/store/carts/${cartId}/line-items/${lineItemId}`, {
      headers: this.headers,
      data: { quantity },
    });
    return (await this.ok<{ cart: Cart }>(res)).cart;
  }

  async updateCart(cartId: string, data: Record<string, unknown>): Promise<Cart> {
    const res = await this.request.post(`/store/carts/${cartId}`, { headers: this.headers, data });
    return (await this.ok<{ cart: Cart }>(res)).cart;
  }

  async listShippingOptions(cartId: string): Promise<ShippingOption[]> {
    const res = await this.request.get('/store/shipping-options', {
      headers: this.headers,
      params: { cart_id: cartId },
    });
    return (await this.ok<{ shipping_options: ShippingOption[] }>(res)).shipping_options;
  }

  async addShippingMethod(cartId: string, optionId: string): Promise<Cart> {
    const res = await this.request.post(`/store/carts/${cartId}/shipping-methods`, {
      headers: this.headers,
      data: { option_id: optionId },
    });
    return (await this.ok<{ cart: Cart }>(res)).cart;
  }

  async createPaymentCollection(cartId: string): Promise<PaymentCollection> {
    const res = await this.request.post('/store/payment-collections', {
      headers: this.headers,
      data: { cart_id: cartId },
    });
    return (await this.ok<{ payment_collection: PaymentCollection }>(res)).payment_collection;
  }

  async initPaymentSession(collectionId: string, providerId: string): Promise<PaymentCollection> {
    const res = await this.request.post(`/store/payment-collections/${collectionId}/payment-sessions`, {
      headers: this.headers,
      data: { provider_id: providerId },
    });
    return (await this.ok<{ payment_collection: PaymentCollection }>(res)).payment_collection;
  }

  rawCompleteCart(cartId: string): Promise<APIResponse> {
    return this.request.post(`/store/carts/${cartId}/complete`, { headers: this.headers });
  }

  /** Returns the body for both outcomes; Medusa answers 200 with type "cart" + error when payment fails. */
  async completeCart(cartId: string): Promise<CompleteCartResult> {
    const res = await this.rawCompleteCart(cartId);
    const body = (await res.json()) as CompleteCartResult & { message?: string };
    // Some Medusa versions return 4xx for payment failures instead of type "cart"
    if (!res.ok()) {
      return { type: 'cart', cart: { id: cartId } as Cart, error: { message: body.message ?? String(res.status()) } };
    }
    return body;
  }
}
