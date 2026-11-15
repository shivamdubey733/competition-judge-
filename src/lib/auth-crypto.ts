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
  if (!storedHash || !storedHash.includes(':')) {
    // Legacy / simple fallback for testing if needed
    return password === storedHash;
  }
  const parts = storedHash.split(':');
  if (parts.length !== 3) return false;

  const [salt, iterStr, originalHash] = parts;
  const iterations = parseInt(iterStr, 10);
  if (isNaN(iterations)) return false;

  const verifyHash = crypto
    .pbkdf2Sync(password, salt, iterations, 64, 'sha512')
    .toString('hex');

  return crypto.timingSafeEqual(
    Buffer.from(verifyHash, 'hex'),
    Buffer.from(originalHash, 'hex')
  );
}
