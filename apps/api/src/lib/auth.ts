/**
 * Better Auth configuration with PostgreSQL adapter
 */
import { betterAuth } from 'better-auth';
import { Pool } from 'pg';
import { env } from '../config/env.js';
import { getPool } from '../db/client.js';

// Create a pg pool for Better Auth
const pgPool = new Pool({
  connectionString: env.DATABASE_URL,
  max: 10,
});

export const auth = betterAuth({
  database: pgPool,
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
  },
  session: {
    expiresIn: 7 * 24 * 60 * 60, // 7 days
    updateAge: 24 * 60 * 60, // 1 day
  },
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  trustedOrigins: [env.WEB_URL],
});

// Graceful shutdown
export async function closeAuthPool(): Promise<void> {
  await pgPool.end();
}