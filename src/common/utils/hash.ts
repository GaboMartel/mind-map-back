import { createHash, randomBytes } from 'crypto';

export function hashSecret(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

export function createOpaqueToken(bytes = 32) {
  return randomBytes(bytes).toString('base64url');
}
