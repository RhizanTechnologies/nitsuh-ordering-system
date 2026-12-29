import 'dotenv/config';
import { createHash, randomBytes } from 'crypto';

// Published in .env.example and in earlier versions of this code, so it must never sign real tokens.
const PUBLISHED_SECRET = 'nitsuh_cafe_jwt_super_secret_key_2026_xyz';

let cachedSecret: string | null = null;

/**
 * Uses JWT_SECRET when it is set to a private value. Otherwise derives a stable secret from
 * DATABASE_URL (private, and identical on every serverless instance) instead of a public default.
 */
export function getJwtSecret(): string {
  if (cachedSecret) return cachedSecret;
  const configured = process.env.JWT_SECRET?.trim();
  if (configured && configured !== PUBLISHED_SECRET) {
    cachedSecret = configured;
    return cachedSecret;
  }
  console.warn('JWT_SECRET is missing or still the example value. Set a private JWT_SECRET in the environment.');
  cachedSecret = process.env.DATABASE_URL
    ? createHash('sha256').update(`nitsuh-jwt:${process.env.DATABASE_URL}`).digest('hex')
    : randomBytes(32).toString('hex');
  return cachedSecret;
}
