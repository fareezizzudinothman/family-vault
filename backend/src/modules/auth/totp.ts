import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP_SECONDS = 30;

export function toBase32(data: Buffer): string {
  let bits = '';
  for (const byte of data) bits += byte.toString(2).padStart(8, '0');
  let output = '';
  for (let i = 0; i < bits.length; i += 5) {
    output += ALPHABET[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)];
  }
  return output;
}

export const createTotpSecret = () => randomBytes(20);

export const currentStep = (now = Date.now()) => Math.floor(now / 1000 / STEP_SECONDS);

/** RFC 6238: HMAC-SHA-1, 6 digits, 30 seconds. These are what authenticator apps support. */
export function totpCode(secret: Buffer, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac('sha1', secret).update(counter).digest();
  const offset = digest[digest.length - 1]! & 0xf;
  const value = digest.readUInt32BE(offset) & 0x7fffffff;
  return String(value % 1_000_000).padStart(6, '0');
}

/** Returns the matching time step, allowing 30 seconds of clock difference either way. */
export function matchTotp(secret: Buffer, code: string, now = Date.now()): number | undefined {
  if (!/^\d{6}$/.test(code)) return undefined;
  const step = currentStep(now);
  return [step, step - 1, step + 1].find((candidate) =>
    timingSafeEqual(Buffer.from(totpCode(secret, candidate)), Buffer.from(code)),
  );
}

export function totpUri(secret: Buffer, email: string): string {
  const label = encodeURIComponent(`Family Vault:${email}`);
  return `otpauth://totp/${label}?secret=${toBase32(secret)}&issuer=Family%20Vault`;
}
