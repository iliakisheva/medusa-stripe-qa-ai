import { expect } from '@playwright/test';
import type { CompleteCartResult, Order } from '../clients/types';

/** Asserts that completing the cart produced an order and returns it (no conditional expects in specs). */
export function expectOrderCreated(result: CompleteCartResult): Order {
  expect(result.type, `Expected an order, got: ${JSON.stringify(result)}`).toBe('order');
  return (result as Extract<CompleteCartResult, { type: 'order' }>).order;
}

/** Order id if the result is an order, otherwise undefined. */
export function orderIdOf(result: CompleteCartResult): string | undefined {
  return result.type === 'order' ? result.order.id : undefined;
}
