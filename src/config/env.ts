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
  /**
   * Secret Medusa's Stripe provider uses to verify webhook signatures. Must equal the backend's
   * STRIPE_WEBHOOK_SECRET; medusa-env/setup-backend.sh defaults it to 'whsec_local'.
   * Only used to sign fake test events locally, never a real Stripe endpoint secret.
   */
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET ?? 'whsec_local',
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

/**
 * Webhook route segment per provider: POST /hooks/payment/<segment>. The payment module prefixes it
 * with "pp_" to find the provider (getWebhookActionAndData in @medusajs/payment, Medusa 2.18).
 */
export const WEBHOOK_PROVIDERS = {
  stripe: 'stripe_stripe',
} as const;
