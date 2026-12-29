import { currentStep, totpCode } from '../../backend/src/modules/auth/totp.js';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** Acts as the authenticator app: turns the displayed key into a code. */
export function codeFromKey(key: string, stepOffset = 0): string {
  const bits = [...key.replaceAll(' ', '')]
    .map((char) => ALPHABET.indexOf(char).toString(2).padStart(5, '0'))
    .join('');
  const secret = Buffer.from(bits.match(/.{8}/g)!.map((byte) => parseInt(byte, 2)));
  return totpCode(secret, currentStep() + stepOffset);
}
