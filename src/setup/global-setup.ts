import { request } from '@playwright/test';
import { AdminClient } from '../clients/admin-client';
import { env, PROVIDERS } from '../config/env';

/**
 * Runs once before all tests:
 * 1. checks the backend is up,
 * 2. logs in as admin and reads the publishable API key,
 * 3. finds the region that serves STOREFRONT_COUNTRY and enables Stripe on it.
 * Values are handed to workers through process.env.
 */
export default async function globalSetup(): Promise<void> {
  // Fail fast on a live Stripe key before anything else runs
  void env.stripeSecretKey;

  const ctx = await request.newContext({ baseURL: env.backendUrl });
  try {
    const health = await ctx.get('/health').catch(() => null);
    if (!health?.ok()) {
      throw new Error(`Medusa backend is not reachable at ${env.backendUrl}. Start it first (see README).`);
    }

    const admin = new AdminClient(ctx);
    await admin.login(env.adminEmail, env.adminPassword);

    process.env.MEDUSA_PUBLISHABLE_KEY = await admin.getPublishableKey();

    const regions = await admin.listRegions();
    const region = regions.find((r) => r.countries?.some((c) => c.iso_2 === env.storefrontCountry));
    if (!region) {
      throw new Error(`No region contains country "${env.storefrontCountry}". Check STOREFRONT_COUNTRY or the seed data.`);
    }
    process.env.MEDUSA_REGION_ID = region.id;

    await admin.setRegionPaymentProviders(region.id, [PROVIDERS.stripe, PROVIDERS.manual]);
  } finally {
    await ctx.dispose();
  }
}
