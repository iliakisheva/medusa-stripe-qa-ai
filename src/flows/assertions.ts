import { setTimeout as sleep } from 'node:timers/promises';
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

/**
 * Asserts that `read()` equals `expected` on every poll for the whole `durationMs`.
 * For "nothing must happen" outcomes (e.g. a forged webhook), where there is no event to wait for:
 * the duration is the documented upper bound after which the app would have acted.
 * Fails on the first poll that differs, so a change is reported as soon as it happens.
 */
export async function expectHoldsFor<T>(
  message: string,
  read: () => Promise<T>,
  expected: T,
  { durationMs, intervalMs = 1_000 }: { durationMs: number; intervalMs?: number },
): Promise<void> {
  const deadline = Date.now() + durationMs;
  for (;;) {
    const actual: unknown = await read();
    expect(actual, `${message} (watched for ${durationMs} ms)`).toEqual(expected);
    if (Date.now() >= deadline) return;
    await sleep(Math.min(intervalMs, Math.max(0, deadline - Date.now())));
  }
}

/**
 * Waits the documented bound `durationMs`, then asserts that `read()` equals `expected`: the settled state.
 * For outcomes where the app legitimately passes through intermediate states first. Example: Medusa 2.18's
 * complete-cart workflow creates the order first and authorizes the payment last; if authorization fails,
 * its compensation deletes the order again (see the header comment of @medusajs/core-flows
 * dist/cart/workflows/complete-cart.js). Use expectHoldsFor when no intermediate change is acceptable.
 */
export async function expectSettledAfter<T>(
  message: string,
  read: () => Promise<T>,
  expected: T,
  { durationMs }: { durationMs: number },
): Promise<void> {
  await sleep(durationMs);
  const actual: unknown = await read();
  expect(actual, `${message} (checked after ${durationMs} ms)`).toEqual(expected);
}
