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

export function passwordStrength(pw: string): { score: 0 | 1 | 2 | 3 | 4; label: string } {
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^a-zA-Z0-9]/.test(pw)) score++;
  // normalize to 0-4
  const s = Math.min(4, Math.max(0, score - 1)) as 0 | 1 | 2 | 3 | 4;
  const labels = ['Ø¶Ø¹ÙŠÙØ© Ø¬Ø¯Ø§Ù‹', 'Ø¶Ø¹ÙŠÙØ©', 'Ù…ØªÙˆØ³Ø·Ø©', 'Ù‚ÙˆÙŠØ©', 'Ù‚ÙˆÙŠØ© Ø¬Ø¯Ø§Ù‹'];
  return { score: s, label: labels[s] };
}
