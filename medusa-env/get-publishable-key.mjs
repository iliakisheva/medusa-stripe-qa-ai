// Prints the seeded publishable API key, so the storefront can be configured.
const base = process.env.MEDUSA_BACKEND_URL ?? 'http://localhost:9000';

const login = await fetch(`${base}/auth/user/emailpass`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: process.env.MEDUSA_ADMIN_EMAIL, password: process.env.MEDUSA_ADMIN_PASSWORD }),
});
if (!login.ok) throw new Error(`Admin login failed: ${login.status}`);
const { token } = await login.json();

const res = await fetch(`${base}/admin/api-keys?type=publishable&limit=1`, {
  headers: { Authorization: `Bearer ${token}` },
});
const { api_keys } = await res.json();
if (!api_keys?.length) throw new Error('No publishable key found');
process.stdout.write(api_keys[0].token);
