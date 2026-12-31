/**
 * Refund request variants. Without `amount`, Medusa refunds the payment's full amount
 * (refundPayment_ in @medusajs/payment, Medusa 2.18), so "no amount" is its own partition.
 */

/** REF-005: refund before capture, with the payment's full amount or with no amount. */
export const refundBeforeCaptureVariants = [
  { name: 'full amount', sendFullAmount: true },
  { name: 'no amount', sendFullAmount: false },
] as const;

/**
 * REF-006: a second refund after a full refund: one minor unit (0.01), or no amount (the full amount again).
 * `knownBug` links the bug report of a variant that fails because of an open Medusa defect.
 */
export const refundAfterFullRefundVariants: readonly { name: string; amount?: number; knownBug?: string }[] = [
  { name: '0.01', amount: 0.01, knownBug: 'docs/bugs/REF-006-phantom-refund.md' },
  { name: 'no amount' },
];
