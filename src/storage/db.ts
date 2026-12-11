import * as FileSystem from 'expo-file-system';
import { Meta, VaultData, WrappedKeyFile } from '../types';
import { decryptVault, encryptVault, EncryptedRecord } from '../crypto/vaultCrypto';
import { DEFAULT_AUTO_LOCK_SECONDS } from '../constants';

const DIR = FileSystem.documentDirectory + 'vault/';
const META_PATH = DIR + 'meta.json';
const WRAPPED_PATH = DIR + 'wrapped_key.json';
const VAULT_PATH = DIR + 'vault.json';

export type EncryptedVaultFile = { version: 1; records: EncryptedRecord[] };

async function ensureDir(): Promise<void> {
  const info = await FileSystem.getInfoAsync(DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(DIR, { intermediates: true });
  }
}

export async function vaultExists(): Promise<boolean> {
  const [m, w, v] = await Promise.all([
    FileSystem.getInfoAsync(META_PATH),
    FileSystem.getInfoAsync(WRAPPED_PATH),
    FileSystem.getInfoAsync(VAULT_PATH),
  ]);
  return m.exists && w.exists && v.exists;
}

export async function saveMeta(meta: Meta): Promise<void> {
  await ensureDir();
  await FileSystem.writeAsStringAsync(META_PATH, JSON.stringify(meta));
}

export async function loadMeta(): Promise<Meta | null> {
  const info = await FileSystem.getInfoAsync(META_PATH);
  if (!info.exists) return null;
  const raw = await FileSystem.readAsStringAsync(META_PATH);
  return JSON.parse(raw) as Meta;
}

export async function saveWrappedKey(w: WrappedKeyFile): Promise<void> {
  await ensureDir();
  await FileSystem.writeAsStringAsync(WRAPPED_PATH, JSON.stringify(w));
}

export async function loadWrappedKey(): Promise<WrappedKeyFile | null> {
  const info = await FileSystem.getInfoAsync(WRAPPED_PATH);
  if (!info.exists) return null;
  const raw = await FileSystem.readAsStringAsync(WRAPPED_PATH);
  return JSON.parse(raw) as WrappedKeyFile;
}

export async function saveVault(dataKey: Uint8Array, vault: VaultData): Promise<void> {
  await ensureDir();
  const enc = encryptVault(dataKey, vault);
  await FileSystem.writeAsStringAsync(VAULT_PATH, JSON.stringify(enc));
}

export async function loadVault(dataKey: Uint8Array): Promise<VaultData> {
  const info = await FileSystem.getInfoAsync(VAULT_PATH);
  if (!info.exists) return { version: 1, entries: [] };
  const raw = await FileSystem.readAsStringAsync(VAULT_PATH);
  const enc = JSON.parse(raw) as EncryptedVaultFile;
  return decryptVault(dataKey, enc);
}

export async function wipeAllVaultFiles(): Promise<void> {
  const info = await FileSystem.getInfoAsync(DIR);
  if (info.exists) {
    await FileSystem.deleteAsync(DIR, { idempotent: true });
  }
}

export function defaultMeta(): Meta {
  return {
    version: 1,
    createdAt: Date.now(),
    autoLockSeconds: DEFAULT_AUTO_LOCK_SECONDS,
    hasPin: false,
    hasPattern: false,
    biometricEnabled: false,
    failedAttempts: 0,
  };
}
