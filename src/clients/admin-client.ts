import { APIRequestContext, APIResponse, expect } from '@playwright/test';
import type { Order, Payment } from './types';

/** Wrapper over the Medusa v2 Admin API (JWT bearer auth). */
export class AdminClient {
  private token?: string;

  constructor(private readonly request: APIRequestContext) {}

  async login(email: string, password: string): Promise<void> {
    const res = await this.request.post('/auth/user/emailpass', { data: { email, password } });
    expect(res.ok(), `Admin login failed: ${res.status()} ${await res.text()}`).toBeTruthy();
    this.token = ((await res.json()) as { token: string }).token;
  }

  private get headers() {
    if (!this.token) throw new Error('AdminClient: call login() first');
    return { Authorization: `Bearer ${this.token}` };
  }

  private async ok<T>(res: APIResponse): Promise<T> {
    expect(res.ok(), `${res.url()} -> ${res.status()}: ${await res.text()}`).toBeTruthy();
    return (await res.json()) as T;
  }

  async getPublishableKey(): Promise<string> {
    const res = await this.request.get('/admin/api-keys', {
      headers: this.headers,
      params: { type: 'publishable', limit: 1 },
    });
    const { api_keys } = await this.ok<{ api_keys: { token: string }[] }>(res);
    if (!api_keys.length) throw new Error('No publishable API key found. Did you run the seed script?');
    return api_keys[0].token;
  }

  async listRegions(): Promise<{ id: string; name: string; currency_code: string; countries: { iso_2: string }[] }[]> {
    const res = await this.request.get('/admin/regions', {
      headers: this.headers,
      params: { fields: '*countries,*payment_providers' },
    });
    return (await this.ok<{ regions: never[] }>(res)).regions;
  }

  async setRegionPaymentProviders(regionId: string, providerIds: string[]): Promise<void> {
    const res = await this.request.post(`/admin/regions/${regionId}`, {
      headers: this.headers,
      data: { payment_providers: providerIds },
    });
    await this.ok(res);
  }

  async getOrder(orderId: string): Promise<Order> {
    const res = await this.request.get(`/admin/orders/${orderId}`, {
      headers: this.headers,
      params: { fields: '*payment_collections,*payment_collections.payments,*payment_collections.payments.refunds' },
    });
    return (await this.ok<{ order: Order }>(res)).order;
  }

  /** Default admin payment fields include captures and refunds (Medusa 2.18 admin payments query-config). */
  async getPayment(paymentId: string): Promise<Payment> {
    const res = await this.request.get(`/admin/payments/${paymentId}`, { headers: this.headers });
    return (await this.ok<{ payment: Payment }>(res)).payment;
  }

  /**
   * Orders whose email matches the free-text search `q`; tests pass a unique customer email.
   * "0 orders" checks depend on `q` searching the email: in Medusa 2.18 `q` searches the order model's
   * `.searchable()` fields, and `email` is one of them (@medusajs/order dist/models/order.js:50).
   * It is also proven at runtime: WH-001 (and the WH-002/WH-003 controls) expect exactly one order for the email.
   */
  async listOrdersByEmail(email: string): Promise<Order[]> {
    const res = await this.request.get('/admin/orders', {
      headers: this.headers,
      params: { q: email, fields: 'id,email,total,currency_code' },
    });
    const { orders } = await this.ok<{ orders: Order[] }>(res);
    // `q` is a search, not an exact filter, so keep only exact matches
    return orders.filter((o) => o.email === email);
  }

  async capturePayment(paymentId: string): Promise<Payment> {
    const res = await this.request.post(`/admin/payments/${paymentId}/capture`, { headers: this.headers, data: {} });
    return (await this.ok<{ payment: Payment }>(res)).payment;
  }

  /** Without `amount`, Medusa refunds the full payment amount (refundPayment_ in @medusajs/payment 2.18). */
  rawRefundPayment(paymentId: string, amount?: number): Promise<APIResponse> {
    return this.request.post(`/admin/payments/${paymentId}/refund`, {
      headers: this.headers,
      data: amount === undefined ? {} : { amount },
    });
  }

  async refundPayment(paymentId: string, amount: number): Promise<Payment> {
    return (await this.ok<{ payment: Payment }>(await this.rawRefundPayment(paymentId, amount))).payment;
  }
}
