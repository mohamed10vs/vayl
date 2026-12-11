import { randomBytesSecure } from '../crypto/vaultCrypto';

const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWER = 'abcdefghijkmnopqrstuvwxyz';
const DIGITS = '23456789';
const SYMBOLS = '!@#$%^&*()-_=+[]{};:,.?/';

export type PasswordOptions = {
  length: number;
  upper: boolean;
  lower: boolean;
  digits: boolean;
  symbols: boolean;
};

export const defaultPasswordOptions: PasswordOptions = {
  length: 20,
  upper: true,
  lower: true,
  digits: true,
  symbols: true,
};

/**
 * Builds a random password from the selected character pools.
 * Every selected pool contributes at least one character, then the result is
 * shuffled, so the character classes are never grouped at the start.
 */
export function generatePassword(opts: PasswordOptions = defaultPasswordOptions): string {
  const pools: string[] = [];
  if (opts.upper) pools.push(UPPER);
  if (opts.lower) pools.push(LOWER);
  if (opts.digits) pools.push(DIGITS);
  if (opts.symbols) pools.push(SYMBOLS);
  const all = pools.join('');
  if (!all) return generatePassword(defaultPasswordOptions);

  const length = Math.max(8, Math.min(64, opts.length));
  const out: string[] = [];

  // ensure at least one from each selected pool
  for (const pool of pools) {
    out.push(pick(pool));
  }
  while (out.length < length) {
    out.push(pick(all));
  }
  // shuffle
  for (let i = out.length - 1; i > 0; i--) {
    const j = randInt(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out.join('');
}

function pick(pool: string): string {
  return pool[randInt(pool.length)];
}

function randInt(maxExclusive: number): number {
  // rejection sampling to avoid bias
  const limit = Math.floor(256 / maxExclusive) * maxExclusive;
  while (true) {
    const b = randomBytesSecure(1)[0];
    if (b < limit) return b % maxExclusive;
  }
}

export const STRENGTH_LABELS = ['Very weak', 'Weak', 'Fair', 'Strong', 'Very strong'] as const;

export type PasswordStrength = {
  score: 0 | 1 | 2 | 3 | 4;
  label: (typeof STRENGTH_LABELS)[number];
};

/**
 * Rough offline strength estimate for the meter shown next to password fields.
 * Length carries the most weight and character variety adds to it. This is a hint
 * for the user, not a measurement of real entropy.
 */
export function passwordStrength(pw: string): PasswordStrength {
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^a-zA-Z0-9]/.test(pw)) score++;
  // The five checks above map onto the four bars of the meter.
  const s = Math.min(4, Math.max(0, score - 1)) as PasswordStrength['score'];
  return { score: s, label: STRENGTH_LABELS[s] };
}
