import crypto from 'node:crypto';

/**
 * Hashes a plaintext password using PBKDF2 with SHA-512 and a secure random salt.
 * Output format: salt:iterations:hash (hex encoded)
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const iterations = 100000;
  const hash = crypto
    .pbkdf2Sync(password, salt, iterations, 64, 'sha512')
    .toString('hex');
  return `${salt}:${iterations}:${hash}`;
}

/**
 * Verifies a plaintext password against a stored PBKDF2 hash.
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  if (!password || !storedHash || !storedHash.includes(':')) {
    return false;
  }
  const parts = storedHash.split(':');
  if (parts.length !== 3) return false;

  const [salt, iterStr, originalHash] = parts;
  const iterations = parseInt(iterStr, 10);
  if (isNaN(iterations) || iterations < 1000) return false;

  const verifyHash = crypto
    .pbkdf2Sync(password, salt, iterations, 64, 'sha512')
    .toString('hex');

  const a = Buffer.from(verifyHash, 'hex');
  const b = Buffer.from(originalHash, 'hex');
  if (a.length !== b.length) return false;

  return crypto.timingSafeEqual(a, b);
}
