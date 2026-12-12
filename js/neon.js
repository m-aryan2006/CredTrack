
import {
  createClient,
  BetterAuthVanillaAdapter,
} from '@neon/neon-js';

const DATA_API_URL = import.meta.env.VITE_NEON_DATA_API_URL;
const AUTH_URL = import.meta.env.VITE_NEON_AUTH_URL;

if (!DATA_API_URL || !AUTH_URL) {
  throw new Error('Neon environment variables are missing.');
}

export const client = createClient({
  auth: {
    url: AUTH_URL,
    adapter: BetterAuthVanillaAdapter(),
  },
  dataApi: {
    url: DATA_API_URL,
  },
});

export async function getSession() {
  const { data, error } = await client.auth.getSession();

  if (error) {
    console.error('Session error:', error);
    return null;
  }

  return data?.session || null;
}
