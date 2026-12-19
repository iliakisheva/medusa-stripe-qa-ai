/**
 * Stripe test-mode PaymentMethod tokens and card numbers.
 * Source: https://docs.stripe.com/testing
 *
 * Tokens (pm_card_*) are used by API tests to confirm PaymentIntents server-side.
 * Card numbers are used by UI tests that type into Stripe Elements.
 */
export const StripeTestPaymentMethods = {
  visaSuccess: 'pm_card_visa',
  mastercardSuccess: 'pm_card_mastercard',
  genericDecline: 'pm_card_chargeDeclined',
  insufficientFunds: 'pm_card_chargeDeclinedInsufficientFunds',
  expiredCard: 'pm_card_chargeDeclinedExpiredCard',
  incorrectCvc: 'pm_card_chargeDeclinedIncorrectCvc',
  threeDSecureRequired: 'pm_card_threeDSecure2Required',
} as const;

export const StripeTestCardNumbers = {
  visaSuccess: '4242424242424242',
  genericDecline: '4000000000000002',
  insufficientFunds: '4000000000009995',
  threeDSecureRequired: '4000002760003184',
} as const;

/** Expected Stripe decline codes, used for data-driven negative tests */
export const declineScenarios = [
  { name: 'generic decline', paymentMethod: StripeTestPaymentMethods.genericDecline, declineCode: 'generic_decline' },
  { name: 'insufficient funds', paymentMethod: StripeTestPaymentMethods.insufficientFunds, declineCode: 'insufficient_funds' },
  { name: 'expired card', paymentMethod: StripeTestPaymentMethods.expiredCard, declineCode: 'expired_card' },
  { name: 'incorrect CVC', paymentMethod: StripeTestPaymentMethods.incorrectCvc, declineCode: 'incorrect_cvc' },
] as const;
