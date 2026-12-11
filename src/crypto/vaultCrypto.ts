import { gcm } from '@noble/ciphers/aes';
import { pbkdf2 } from '@noble/hashes/pbkdf2';
import { sha256 } from '@noble/hashes/sha256';
import * as Crypto from 'expo-crypto';
import { KdfParams, VaultData, VaultEntry, WrappedKeyFile } from '../types';

// --- encoding helpers ---
export function utf8Encode(str: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str);
  }
  // Fallback
  const encoded = unescape(encodeURIComponent(str));
  const bytes = new Uint8Array(encoded.length);
  for (let i = 0; i < encoded.length; i++) bytes[i] = encoded.charCodeAt(i);
  return bytes;
}
export function utf8Decode(bytes: Uint8Array): string {
  if (typeof TextDecoder !== 'undefined') {
    return new TextDecoder().decode(bytes);
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return decodeURIComponent(escape(binary));
}

function hasBtoa(): boolean {
  return typeof btoa === 'function' && typeof atob === 'function';
}

export function bytesToBase64(bytes: Uint8Array): string {
  if (hasBtoa()) {
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }
  // Fallback: manual base64
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triplet = (b0 << 16) | (b1 << 8) | b2;
    out += chars[(triplet >> 18) & 63] + chars[(triplet >> 12) & 63] + (i + 1 < bytes.length ? chars[(triplet >> 6) & 63] : '=') + (i + 2 < bytes.length ? chars[triplet & 63] : '=');
  }
  return out;
}
export function base64ToBytes(b64: string): Uint8Array {
  if (hasBtoa()) {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const clean = b64.replace(/[^A-Za-z0-9+/=]/g, '');
  const out: number[] = [];
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = chars.indexOf(clean[i]);
    const c1 = chars.indexOf(clean[i + 1]);
    const c2 = clean[i + 2] === '=' ? -1 : chars.indexOf(clean[i + 2]);
    const c3 = clean[i + 3] === '=' ? -1 : chars.indexOf(clean[i + 3]);
    const triplet = (c0 << 18) | (c1 << 12) | ((c2 === -1 ? 0 : c2) << 6) | (c3 === -1 ? 0 : c3);
    out.push((triplet >> 16) & 255);
    if (c2 !== -1) out.push((triplet >> 8) & 255);
    if (c3 !== -1) out.push(triplet & 255);
  }
  return new Uint8Array(out);
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function randomBytesSecure(n: number): Uint8Array {
  // expo-crypto provides cryptographically secure random bytes
  return Crypto.getRandomBytes(n);
}

export function randomId(): string {
  return bytesToHex(randomBytesSecure(16));
}

// --- KDF ---
// PBKDF2-SHA256. Default 120k iterations: fast on mobile (pure JS) while still
// providing strong brute-force resistance for a good master password. The vault data
// is protected by a random 256-bit key + AES-256-GCM (unique IV per record);
// the KDF protects the master-password wrapping.
export const DEFAULT_KDF_ITERATIONS = 120_000;

export function deriveKeyFromPassword(
  password: string,
  salt: Uint8Array,
  iterations: number = DEFAULT_KDF_ITERATIONS,
): Uint8Array {
  return pbkdf2(sha256, utf8Encode(password), salt, { c: iterations, dkLen: 32 });
}

// --- AES-256-GCM ---
export function aesGcmEncrypt(key: Uint8Array, plaintext: Uint8Array): { ivB64: string; cipherB64: string } {
  const iv = randomBytesSecure(12); // 96-bit IV, unique per record
  const cipher = gcm(key, iv).encrypt(plaintext);
  return { ivB64: bytesToBase64(iv), cipherB64: bytesToBase64(cipher) };
}

export function aesGcmDecrypt(key: Uint8Array, ivB64: string, cipherB64: string): Uint8Array {
  const iv = base64ToBytes(ivB64);
  const cipher = base64ToBytes(cipherB64);
  return gcm(key, iv).decrypt(cipher);
}

// --- data key management ---
export function generateDataKey(): Uint8Array {
  return randomBytesSecure(32); // 256-bit
}

const VERIFIER_PLAINTEXT = 'password_pro_v1_verifier';

export function createWrappedKeyFile(masterPassword: string, dataKey: Uint8Array): WrappedKeyFile {
  const salt = randomBytesSecure(16);
  const iterations = DEFAULT_KDF_ITERATIONS;
  const derived = deriveKeyFromPassword(masterPassword, salt, iterations);
  const wrap = aesGcmEncrypt(derived, dataKey);
  const verifier = aesGcmEncrypt(derived, utf8Encode(VERIFIER_PLAINTEXT));
  return {
    version: 1,
    kdf: { algo: 'pbkdf2-sha256', iterations, saltB64: bytesToBase64(salt) },
    wrappedDataKeyB64: wrap.cipherB64,
    wrapIvB64: wrap.ivB64,
    verifierB64: verifier.cipherB64,
    verifierIvB64: verifier.ivB64,
  };
}

export function unwrapDataKey(masterPassword: string, wrapped: WrappedKeyFile): Uint8Array {
  const salt = base64ToBytes(wrapped.kdf.saltB64);
  const derived = deriveKeyFromPassword(masterPassword, salt, wrapped.kdf.iterations);
  // verify password first
  const verifierBytes = aesGcmDecrypt(derived, wrapped.verifierIvB64, wrapped.verifierB64);
  const verifierText = utf8Decode(verifierBytes);
  if (verifierText !== VERIFIER_PLAINTEXT) {
    throw new Error('BAD_PASSWORD');
  }
  const dataKey = aesGcmDecrypt(derived, wrapped.wrapIvB64, wrapped.wrappedDataKeyB64);
  if (dataKey.length !== 32) throw new Error('BAD_KEY_LENGTH');
  return dataKey;
}

export function rewrapDataKey(newMasterPassword: string, dataKey: Uint8Array): WrappedKeyFile {
  return createWrappedKeyFile(newMasterPassword, dataKey);
}

// --- per-record encryption ---
// Each record is encrypted as a JSON payload with its own IV.
export type EncryptedRecord = {
  id: string;
  ivB64: string;
  cipherB64: string;
  createdAt: number;
  updatedAt: number;
  // platformKey stored in plaintext for grouping/indexing? No - that leaks info.
  // We'll encrypt the full payload. Grouping is done after decryption in memory.
};

export function encryptEntry(dataKey: Uint8Array, entry: VaultEntry): EncryptedRecord {
  const payload = utf8Encode(JSON.stringify(entry));
  const { ivB64, cipherB64 } = aesGcmEncrypt(dataKey, payload);
  return {
    id: entry.id,
    ivB64,
    cipherB64,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
  };
}

export function decryptEntry(dataKey: Uint8Array, rec: EncryptedRecord): VaultEntry {
  const bytes = aesGcmDecrypt(dataKey, rec.ivB64, rec.cipherB64);
  return JSON.parse(utf8Decode(bytes)) as VaultEntry;
}

export function encryptVault(dataKey: Uint8Array, vault: VaultData): { version: 1; records: EncryptedRecord[] } {
  return {
    version: 1,
    records: vault.entries.map((e) => encryptEntry(dataKey, e)),
  };
}

export function decryptVault(dataKey: Uint8Array, enc: { version: 1; records: EncryptedRecord[] }): VaultData {
  const entries = enc.records.map((r) => decryptEntry(dataKey, r));
  return { version: 1, entries };
}

// --- backup (whole-file encryption derived from master password) ---
export type BackupFile = {
  format: 'password-pro-backup';
  version: 1;
  kdf: KdfParams;
  ivB64: string;
  cipherB64: string;
};

export function createBackup(masterPassword: string, vault: VaultData): BackupFile {
  const salt = randomBytesSecure(16);
  const iterations = DEFAULT_KDF_ITERATIONS;
  const derived = deriveKeyFromPassword(masterPassword, salt, iterations);
  const payload = utf8Encode(JSON.stringify(vault));
  const { ivB64, cipherB64 } = aesGcmEncrypt(derived, payload);
  return {
    format: 'password-pro-backup',
    version: 1,
    kdf: { algo: 'pbkdf2-sha256', iterations, saltB64: bytesToBase64(salt) },
    ivB64,
    cipherB64,
  };
}

export function restoreBackup(masterPassword: string, backup: BackupFile): VaultData {
  if (backup.format !== 'password-pro-backup' || backup.version !== 1) {
    throw new Error('BAD_BACKUP_FORMAT');
  }
  const salt = base64ToBytes(backup.kdf.saltB64);
  const derived = deriveKeyFromPassword(masterPassword, salt, backup.kdf.iterations);
  const bytes = aesGcmDecrypt(derived, backup.ivB64, backup.cipherB64);
  const data = JSON.parse(utf8Decode(bytes)) as VaultData;
  if (!data || data.version !== 1 || !Array.isArray(data.entries)) {
    throw new Error('BAD_BACKUP_DATA');
  }
  return data;
}

// --- PIN/pattern verifier helpers (for quick unlock local check) ---
export function createQuickVerifier(secret: string): { saltB64: string; hashB64: string; iterations: number } {
  const salt = randomBytesSecure(16);
  const iterations = 200_000;
  const hash = pbkdf2(sha256, utf8Encode(secret), salt, { c: iterations, dkLen: 32 });
  return { saltB64: bytesToBase64(salt), hashB64: bytesToBase64(hash), iterations };
}

export function verifyQuickSecret(
  secret: string,
  v: { saltB64: string; hashB64: string; iterations: number },
): boolean {
  const salt = base64ToBytes(v.saltB64);
  const hash = pbkdf2(sha256, utf8Encode(secret), salt, { c: v.iterations, dkLen: 32 });
  const expected = base64ToBytes(v.hashB64);
  if (hash.length !== expected.length) return false;
  // constant-time compare
  let diff = 0;
  for (let i = 0; i < hash.length; i++) diff |= hash[i] ^ expected[i];
  return diff === 0;
}
