import { describe, expect, it } from 'vitest';
import {
  hashPassword,
  assertAcceptablePassword,
  needsRehash,
  verifyPassword,
} from '../../backend/src/modules/auth/password.js';
import { matchTotp, toBase32, totpCode, totpUri } from '../../backend/src/modules/auth/totp.js';
import { decrypt, encrypt } from '../../backend/src/utils/crypto.js';

describe('passwords', () => {
  it('hashes with Argon2id and a new salt each time', async () => {
    const [first, second] = await Promise.all([hashPassword('same'), hashPassword('same')]);
    expect(first).toMatch(/^\$argon2id\$v=19\$m=65536,t=3,p=1\$/);
    expect(first).not.toBe(second);
    expect(await verifyPassword(first, 'same')).toBe(true);
    expect(await verifyPassword(first, 'Same')).toBe(false);
    expect(await verifyPassword(undefined, 'decoy')).toBe(false);
    expect(needsRehash(first)).toBe(false);
  });

  it.each([
    ['short', 'at least 12'],
    ['x'.repeat(129), 'at most 128'],
    ['ababababababab', 'different characters'],
    ['my-Aminah-password', 'email address'],
  ])('rejects %s', (password, reason) => {
    const check = () => assertAcceptablePassword(password, 'aminah@example.com', 'password');
    expect(check).toThrow(reason);
  });

  it('accepts a passphrase', () => {
    const check = () => assertAcceptablePassword('river lamp orange', 'a@b.co', 'password');
    expect(check).not.toThrow();
  });
});

describe('TOTP', () => {
  const secret = Buffer.from('12345678901234567890');

  // Test vectors from RFC 6238, appendix B, shortened to 6 digits.
  it.each([
    [59, '287082'],
    [1111111109, '081804'],
    [1111111111, '050471'],
    [1234567890, '005924'],
    [2000000000, '279037'],
    [20000000000, '353130'],
  ])('matches the RFC at %i seconds', (seconds, code) => {
    expect(totpCode(secret, Math.floor(seconds / 30))).toBe(code);
    expect(matchTotp(secret, code, seconds * 1000)).toBe(Math.floor(seconds / 30));
  });

  it('allows one step of clock difference and no more', () => {
    const at = (offset: number) => matchTotp(secret, totpCode(secret, 1000 + offset), 30_000_000);
    expect([-2, -1, 0, 1, 2].map(at)).toEqual([undefined, 999, 1000, 1001, undefined]);
  });

  it.each(['', '12345', '1234567', 'abcdef', '１２３４５６'])(
    'rejects malformed code %j',
    (code) => {
      expect(matchTotp(secret, code)).toBeUndefined();
    },
  );

  it('encodes the key for authenticator apps', () => {
    expect(toBase32(secret)).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    expect(totpUri(secret, 'a+b@example.com')).toContain('Family%20Vault%3Aa%2Bb%40example.com');
  });
});

describe('encryption', () => {
  const key = Buffer.alloc(32, 1);
  const data = encrypt(key, Buffer.from('secret'), 'user-1');

  it('round-trips and hides the content', () => {
    expect(decrypt(key, data, 'user-1').toString()).toBe('secret');
    expect(data.includes('secret')).toBe(false);
  });

  it('fails with another key, another owner or changed data', () => {
    const changed = Buffer.from(data);
    changed[changed.length - 1]! ^= 1;
    expect(() => decrypt(Buffer.alloc(32, 2), data, 'user-1')).toThrow();
    expect(() => decrypt(key, data, 'user-2')).toThrow();
    expect(() => decrypt(key, changed, 'user-1')).toThrow();
  });
});
