import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { Meta, VaultData, VaultEntry } from '../types';
import {
  bytesToBase64,
  base64ToBytes,
  createWrappedKeyFile,
  createQuickVerifier,
  generateDataKey,
  randomId,
  restoreBackup,
  rewrapDataKey,
  unwrapDataKey,
  verifyQuickSecret,
  createBackup,
} from '../crypto/vaultCrypto';
import {
  defaultMeta,
  loadMeta,
  loadVault,
  loadWrappedKey,
  saveMeta,
  saveVault,
  saveWrappedKey,
  vaultExists,
} from '../storage/db';
import {
  DEFAULT_AUTO_LOCK_SECONDS,
  LOCKOUT_BASE_MS,
  LOCKOUT_MAX_MS,
  LOCKOUT_THRESHOLD,
} from '../constants';
import {
  getDataKeyFromSecureStore,
  saveDataKeyToSecureStore,
  setBiometricFlag,
} from '../storage/secure';

type VaultContextValue = {
  ready: boolean;
  initialized: boolean; // vault has been set up
  locked: boolean;
  meta: Meta | null;
  entries: VaultEntry[];
  // setup
  setupMasterPassword: (password: string) => Promise<void>;
  finishSetup: () => Promise<void>;
  // unlock
  unlockWithMasterPassword: (password: string) => Promise<boolean>;
  unlockWithPin: (pin: string) => Promise<boolean>;
  unlockWithPattern: (pattern: string) => Promise<boolean>;
  unlockWithBiometric: () => Promise<{ ok: boolean; error?: string }>;
  lock: () => void;
  // entries
  addEntry: (input: Omit<VaultEntry, 'id' | 'createdAt' | 'updatedAt'>) => Promise<VaultEntry>;
  updateEntry: (id: string, patch: Partial<Omit<VaultEntry, 'id' | 'createdAt'>>) => Promise<void>;
  deleteEntry: (id: string) => Promise<void>;
  refresh: () => Promise<void>;
  // settings
  changeMasterPassword: (current: string, next: string) => Promise<boolean>;
  setPin: (pin: string | null) => Promise<void>;
  setPattern: (pattern: string | null) => Promise<void>;
  setBiometricEnabled: (enabled: boolean) => Promise<void>;
  setAutoLockSeconds: (seconds: number) => Promise<void>;
  // backup
  exportBackup: (masterPassword: string) => Promise<string>;
  importBackup: (masterPassword: string, backupJson: string) => Promise<boolean>;
  // security state
  recordFailedAttempt: () => Promise<{ lockedUntil?: number; attempts: number }>;
  resetFailedAttempts: () => Promise<void>;
  getLockoutMsRemaining: () => number;
  // biometric info
  biometricAvailable: boolean;
  biometricEnrolled: boolean;
  biometricSupportedName: string;
  refreshBiometricStatus: () => Promise<void>;
};

const VaultContext = createContext<VaultContextValue | null>(null);

export function useVault() {
  const ctx = useContext(VaultContext);
  if (!ctx) throw new Error('useVault must be used within VaultProvider');
  return ctx;
}

/** Delay applied after a failed unlock, doubling past the threshold and capped. */
function computeLockoutMs(failedAttempts: number): number {
  if (failedAttempts < LOCKOUT_THRESHOLD) return 0;
  const step = failedAttempts - (LOCKOUT_THRESHOLD - 1); // 1 on the first failure past the threshold
  const ms = LOCKOUT_BASE_MS * Math.pow(2, Math.min(step - 1, 4));
  return Math.min(ms, LOCKOUT_MAX_MS);
}

export function VaultProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [initialized, setInitialized] = useState(false);
  const [locked, setLocked] = useState(true);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [entries, setEntries] = useState<VaultEntry[]>([]);
  const dataKeyRef = useRef<Uint8Array | null>(null);
  const backgroundAtRef = useRef<number | null>(null);

  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricEnrolled, setBiometricEnrolled] = useState(false);
  const [biometricSupportedName, setBiometricSupportedName] = useState('Biometrics');

  const refreshBiometricStatus = useCallback(async () => {
    try {
      const has = await LocalAuthentication.hasHardwareAsync();
      const enrolled = has ? await LocalAuthentication.isEnrolledAsync() : false;
      const types = has ? await LocalAuthentication.supportedAuthenticationTypesAsync() : [];
      setBiometricAvailable(has);
      setBiometricEnrolled(enrolled);
      // Name
      if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
        setBiometricSupportedName('Fingerprint');
      } else if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
        setBiometricSupportedName('Face unlock');
      } else {
        setBiometricSupportedName('Biometrics');
      }
    } catch {
      setBiometricAvailable(false);
      setBiometricEnrolled(false);
    }
  }, []);

  const loadAllMeta = useCallback(async () => {
    const m = await loadMeta();
    setMeta(m);
    return m;
  }, []);

  useEffect(() => {
    (async () => {
      const exists = await vaultExists();
      setInitialized(exists);
      if (exists) {
        await loadAllMeta();
      }
      await refreshBiometricStatus();
      setReady(true);
    })();
  }, [loadAllMeta, refreshBiometricStatus]);

  const persistMeta = useCallback(async (next: Meta) => {
    setMeta(next);
    await saveMeta(next);
  }, []);

  const lock = useCallback(() => {
    dataKeyRef.current = null;
    setEntries([]);
    setLocked(true);
  }, []);

  // Auto-lock after background
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state: AppStateStatus) => {
      if (state === 'background' || state === 'inactive') {
        if (backgroundAtRef.current == null) backgroundAtRef.current = Date.now();
      } else if (state === 'active') {
        const at = backgroundAtRef.current;
        backgroundAtRef.current = null;
        if (at != null && !locked && meta) {
          const elapsed = Date.now() - at;
          if (elapsed >= (meta.autoLockSeconds ?? DEFAULT_AUTO_LOCK_SECONDS) * 1000) {
            lock();
          }
        }
      }
    });
    return () => sub.remove();
  }, [locked, meta, lock]);

  const unlockWithDataKey = useCallback(async (dataKey: Uint8Array) => {
    dataKeyRef.current = dataKey;
    const vault = await loadVault(dataKey);
    setEntries(vault.entries);
    setLocked(false);
    // reset failed attempts on success
    const m = await loadMeta();
    if (m && (m.failedAttempts !== 0 || m.lockUntil)) {
      const next = { ...m, failedAttempts: 0, lockUntil: undefined };
      await persistMeta(next);
    }
  }, [persistMeta]);

  const getLockoutMsRemaining = useCallback(() => {
    if (!meta?.lockUntil) return 0;
    return Math.max(0, meta.lockUntil - Date.now());
  }, [meta]);

  const recordFailedAttempt = useCallback(async () => {
    const m = (await loadMeta()) ?? defaultMeta();
    const failedAttempts = (m.failedAttempts ?? 0) + 1;
    const lockoutMs = computeLockoutMs(failedAttempts);
    const next: Meta = {
      ...m,
      failedAttempts,
      lockUntil: lockoutMs > 0 ? Date.now() + lockoutMs : undefined,
    };
    await persistMeta(next);
    return { lockedUntil: next.lockUntil, attempts: failedAttempts };
  }, [persistMeta]);

  const resetFailedAttempts = useCallback(async () => {
    const m = (await loadMeta()) ?? defaultMeta();
    if (m.failedAttempts === 0 && !m.lockUntil) return;
    await persistMeta({ ...m, failedAttempts: 0, lockUntil: undefined });
  }, [persistMeta]);

  const setupMasterPassword = useCallback(async (password: string) => {
    const dataKey = generateDataKey();
    const wrapped = createWrappedKeyFile(password, dataKey);
    const meta0 = defaultMeta();
    const emptyVault: VaultData = { version: 1, entries: [] };
    await saveWrappedKey(wrapped);
    await saveVault(dataKey, emptyVault);
    await saveMeta(meta0);
    await saveDataKeyToSecureStore(bytesToBase64(dataKey));
    dataKeyRef.current = dataKey;
    setMeta(meta0);
    setEntries([]);
    // initialized stays false until finishSetup() so SetupScreen can show quick-unlock step
    setLocked(false);
  }, []);

  const finishSetup = useCallback(async () => {
    setInitialized(true);
  }, []);

  const unlockWithMasterPassword = useCallback(async (password: string): Promise<boolean> => {
    const wrapped = await loadWrappedKey();
    if (!wrapped) return false;
    try {
      const dataKey = unwrapDataKey(password, wrapped);
      // Ensure quick-unlock copy exists in secure store
      await saveDataKeyToSecureStore(bytesToBase64(dataKey));
      await unlockWithDataKey(dataKey);
      return true;
    } catch {
      return false;
    }
  }, [unlockWithDataKey]);

  const unlockWithPin = useCallback(async (pin: string): Promise<boolean> => {
    const m = await loadMeta();
    if (!m?.hasPin || !m.pinVerifier) return false;
    if (!verifyQuickSecret(pin, m.pinVerifier)) return false;
    const b64 = await getDataKeyFromSecureStore();
    if (!b64) return false;
    try {
      await unlockWithDataKey(base64ToBytes(b64));
      return true;
    } catch {
      return false;
    }
  }, [unlockWithDataKey]);

  const unlockWithPattern = useCallback(async (pattern: string): Promise<boolean> => {
    const m = await loadMeta();
    if (!m?.hasPattern || !m.patternVerifier) return false;
    if (!verifyQuickSecret(pattern, m.patternVerifier)) return false;
    const b64 = await getDataKeyFromSecureStore();
    if (!b64) return false;
    try {
      await unlockWithDataKey(base64ToBytes(b64));
      return true;
    } catch {
      return false;
    }
  }, [unlockWithDataKey]);

  const unlockWithBiometric = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    const m = await loadMeta();
    if (!m?.biometricEnabled) return { ok: false, error: 'Biometric unlock is not enabled.' };
    try {
      const has = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (!has) return { ok: false, error: 'This device has no biometric hardware.' };
      if (!enrolled) return { ok: false, error: 'No fingerprint or face is enrolled on this device.' };
      const res = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock your vault with biometrics',
        cancelLabel: 'Cancel',
        disableDeviceFallback: true,
        biometricsSecurityLevel: 'strong',
      } as any);
      if (!res.success) {
        return { ok: false, error: res.error === 'user_cancel' ? undefined : 'Biometric verification failed.' };
      }
      const b64 = await getDataKeyFromSecureStore();
      if (!b64) return { ok: false, error: 'The vault key is missing from secure storage. Unlock with your master password.' };
      await unlockWithDataKey(base64ToBytes(b64));
      return { ok: true };
    } catch (e: any) {
      return { ok: false, error: 'Could not use biometrics.' };
    }
  }, [unlockWithDataKey]);

  const persistVault = useCallback(async (nextEntries: VaultEntry[]) => {
    const dk = dataKeyRef.current;
    if (!dk) throw new Error('VAULT_LOCKED');
    const vault: VaultData = { version: 1, entries: nextEntries };
    await saveVault(dk, vault);
    setEntries(nextEntries);
  }, []);

  const addEntry = useCallback(async (input: Omit<VaultEntry, 'id' | 'createdAt' | 'updatedAt'>) => {
    const now = Date.now();
    const entry: VaultEntry = { ...input, id: randomId(), createdAt: now, updatedAt: now };
    const next = [entry, ...entries];
    await persistVault(next);
    return entry;
  }, [entries, persistVault]);

  const updateEntry = useCallback(async (id: string, patch: Partial<Omit<VaultEntry, 'id' | 'createdAt'>>) => {
    const next = entries.map((e) => (e.id === id ? { ...e, ...patch, updatedAt: Date.now() } : e));
    await persistVault(next);
  }, [entries, persistVault]);

  const deleteEntry = useCallback(async (id: string) => {
    const next = entries.filter((e) => e.id !== id);
    await persistVault(next);
  }, [entries, persistVault]);

  const refresh = useCallback(async () => {
    const dk = dataKeyRef.current;
    if (!dk) return;
    const vault = await loadVault(dk);
    setEntries(vault.entries);
    const m = await loadMeta();
    setMeta(m);
  }, []);

  const changeMasterPassword = useCallback(async (current: string, nextPw: string): Promise<boolean> => {
    const wrapped = await loadWrappedKey();
    if (!wrapped) return false;
    try {
      const dataKey = unwrapDataKey(current, wrapped);
      const newWrapped = rewrapDataKey(nextPw, dataKey);
      await saveWrappedKey(newWrapped);
      // keep same data key in secure store
      await saveDataKeyToSecureStore(bytesToBase64(dataKey));
      return true;
    } catch {
      return false;
    }
  }, []);

  const setPin = useCallback(async (pin: string | null) => {
    const m = (await loadMeta()) ?? defaultMeta();
    if (!pin) {
      await persistMeta({ ...m, hasPin: false, pinVerifier: undefined });
      return;
    }
    const pinVerifier = createQuickVerifier(pin);
    await persistMeta({ ...m, hasPin: true, pinVerifier });
    // make sure data key is in secure store (it is if unlocked/setup)
    if (dataKeyRef.current) {
      await saveDataKeyToSecureStore(bytesToBase64(dataKeyRef.current));
    }
  }, [persistMeta]);

  const setPattern = useCallback(async (pattern: string | null) => {
    const m = (await loadMeta()) ?? defaultMeta();
    if (!pattern) {
      await persistMeta({ ...m, hasPattern: false, patternVerifier: undefined });
      return;
    }
    const patternVerifier = createQuickVerifier(pattern);
    await persistMeta({ ...m, hasPattern: true, patternVerifier });
    if (dataKeyRef.current) {
      await saveDataKeyToSecureStore(bytesToBase64(dataKeyRef.current));
    }
  }, [persistMeta]);

  const setBiometricEnabled = useCallback(async (enabled: boolean) => {
    const m = (await loadMeta()) ?? defaultMeta();
    await persistMeta({ ...m, biometricEnabled: enabled });
    await setBiometricFlag(enabled);
    if (enabled && dataKeyRef.current) {
      await saveDataKeyToSecureStore(bytesToBase64(dataKeyRef.current));
    }
  }, [persistMeta]);

  const setAutoLockSeconds = useCallback(async (seconds: number) => {
    const m = (await loadMeta()) ?? defaultMeta();
    await persistMeta({ ...m, autoLockSeconds: seconds });
  }, [persistMeta]);

  const exportBackup = useCallback(async (masterPassword: string): Promise<string> => {
    // verify password
    const wrapped = await loadWrappedKey();
    if (!wrapped) throw new Error('NO_VAULT');
    // this will throw if wrong
    unwrapDataKey(masterPassword, wrapped);
    const dk = dataKeyRef.current;
    if (!dk) throw new Error('VAULT_LOCKED');
    const vault: VaultData = { version: 1, entries };
    const backup = createBackup(masterPassword, vault);
    return JSON.stringify(backup);
  }, [entries]);

  const importBackup = useCallback(async (masterPassword: string, backupJson: string): Promise<boolean> => {
    try {
      const backup = JSON.parse(backupJson);
      const vault = restoreBackup(masterPassword, backup);
      // Rebuild vault with a fresh data key on this device
      const dataKey = generateDataKey();
      const wrapped = createWrappedKeyFile(masterPassword, dataKey);
      const m = defaultMeta();
      await saveWrappedKey(wrapped);
      await saveVault(dataKey, vault);
      await saveMeta(m);
      await saveDataKeyToSecureStore(bytesToBase64(dataKey));
      dataKeyRef.current = dataKey;
      setMeta(m);
      setEntries(vault.entries);
      setInitialized(true);
      setLocked(false);
      return true;
    } catch {
      return false;
    }
  }, []);

  const value = useMemo<VaultContextValue>(() => ({
    ready,
    initialized,
    locked,
    meta,
    entries,
    setupMasterPassword,
    finishSetup,
    unlockWithMasterPassword,
    unlockWithPin,
    unlockWithPattern,
    unlockWithBiometric,
    lock,
    addEntry,
    updateEntry,
    deleteEntry,
    refresh,
    changeMasterPassword,
    setPin,
    setPattern,
    setBiometricEnabled,
    setAutoLockSeconds,
    exportBackup,
    importBackup,
    recordFailedAttempt,
    resetFailedAttempts,
    getLockoutMsRemaining,
    biometricAvailable,
    biometricEnrolled,
    biometricSupportedName,
    refreshBiometricStatus,
  }), [ready, initialized, locked, meta, entries, setupMasterPassword, finishSetup, unlockWithMasterPassword, unlockWithPin, unlockWithPattern, unlockWithBiometric, lock, addEntry, updateEntry, deleteEntry, refresh, changeMasterPassword, setPin, setPattern, setBiometricEnabled, setAutoLockSeconds, exportBackup, importBackup, recordFailedAttempt, resetFailedAttempts, getLockoutMsRemaining, biometricAvailable, biometricEnrolled, biometricSupportedName, refreshBiometricStatus]);

  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>;
}


