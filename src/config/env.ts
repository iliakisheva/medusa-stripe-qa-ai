import 'dotenv/config';

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required env var ${name}. Copy .env.example to .env and fill it in.`);
  }
  return value;
}

export const env = {
  backendUrl: process.env.MEDUSA_BACKEND_URL ?? 'http://localhost:9000',
  storefrontUrl: process.env.STOREFRONT_URL ?? 'http://localhost:8000',
  storefrontCountry: process.env.STOREFRONT_COUNTRY ?? 'dk',
  get adminEmail() {
    return required('MEDUSA_ADMIN_EMAIL');
  },
  get adminPassword() {
    return required('MEDUSA_ADMIN_PASSWORD');
  },
  get stripeSecretKey() {
    const key = required('STRIPE_SECRET_KEY');
    // Safety rule: this suite must never touch live payments.
    if (!key.startsWith('sk_test_')) {
      throw new Error('STRIPE_SECRET_KEY must be a TEST mode key (sk_test_...). Refusing to run.');
    }
    return key;
  },
  // Written by global-setup, read by workers
  get publishableKey() {
    return required('MEDUSA_PUBLISHABLE_KEY');
  },
  get regionId() {
    return required('MEDUSA_REGION_ID');
  },
};

/** Medusa v2 payment provider IDs: pp_<provider resolve id>_<config id> */
export const PROVIDERS = {
  stripe: 'pp_stripe_stripe',
  manual: 'pp_system_default',
} as const;
