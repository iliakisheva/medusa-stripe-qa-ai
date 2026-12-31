import { APIRequestContext, APIResponse } from '@playwright/test';
import { WEBHOOK_PROVIDERS } from '../config/env';

/**
 * Wrapper over Medusa's payment webhook route, POST /hooks/payment/:provider (no auth, no publishable key).
 * Medusa 2.18 queues the event and answers 200 before checking the signature
 * (@medusajs/medusa/dist/api/hooks/payment/[provider]/route.js), so callers assert outcomes, not the status.
 */
export class HooksClient {
  constructor(private readonly request: APIRequestContext) {}

  /**
   * Sends `payload` byte-for-byte: the signature covers the raw string, so it must not be re-serialized.
   * Omit `signature` to send no `stripe-signature` header at all.
   */
  rawPostStripeWebhook(payload: string, signature?: string): Promise<APIResponse> {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (signature !== undefined) headers['stripe-signature'] = signature;
    return this.request.post(`/hooks/payment/${WEBHOOK_PROVIDERS.stripe}`, { headers, data: payload });
  }
}
