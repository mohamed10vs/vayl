export type VaultEntry = {
  id: string;
  platformName: string; // e.g. TikTok
  platformKey: string; // normalized key for grouping (domain or lowercase name)
  link?: string;
  username: string;
  password: string;
  notes?: string;
  createdAt: number;
  updatedAt: number;
};

export type VaultData = {
  version: 1;
  entries: VaultEntry[];
};

export type KdfParams = {
  algo: 'pbkdf2-sha256';
  iterations: number;
  saltB64: string;
};

export type WrappedKeyFile = {
  version: 1;
  kdf: KdfParams;
  // The data key wrapped (encrypted) with the master-password-derived key.
  // AES-256-GCM: iv + ciphertext + tag (base64 combined)
  wrappedDataKeyB64: string;
  wrapIvB64: string;
  // verifier: encrypt a known constant with the derived key to confirm password
  verifierB64: string;
  verifierIvB64: string;
};

export type Meta = {
  version: 1;
  createdAt: number;
  autoLockSeconds: number;
  hasPin: boolean;
  hasPattern: boolean;
  biometricEnabled: boolean;
  // stored as PBKDF2 hash for local verification (not the master password)
  pinVerifier?: {
    saltB64: string;
    hashB64: string;
    iterations: number;
  };
  patternVerifier?: {
    saltB64: string;
    hashB64: string;
    iterations: number;
  };
  failedAttempts: number;
  lockUntil?: number; // epoch ms
};

export type PlatformGroup = {
  key: string;
  name: string;
  iconName: string | null; // ionicons name or null for letter avatar
  color: string;
  count: number;
  entries: VaultEntry[];
};
