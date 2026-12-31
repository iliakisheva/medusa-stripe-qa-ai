/** Quantity changes made after the payment session started (PAY-007): the total goes up and down. */
export const quantityChanges = [
  { name: '1 to 2', from: 1, to: 2 },
  { name: '2 to 1', from: 2, to: 1 },
] as const;
