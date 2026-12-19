import { randomUUID } from 'node:crypto';

/** Unique test customer per call, so parallel tests never share state. */
export function buildCustomer(countryCode: string) {
  const id = randomUUID().slice(0, 8);
  return {
    email: `qa+${id}@example.com`,
    shipping_address: {
      first_name: 'Test',
      last_name: `Buyer-${id}`,
      address_1: 'Testvej 1',
      city: 'Copenhagen',
      postal_code: '2100',
      country_code: countryCode,
      phone: '+4512345678',
    },
  };
}
