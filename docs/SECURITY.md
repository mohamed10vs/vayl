# Security design

This document describes how Vayl protects a vault, what it protects against, and what it
deliberately does not. It matches the code in `src/crypto/`, `src/storage/` and
`src/context/VaultContext.tsx`.

## Goals

1. A vault file copied off the device is useless without the master password.
2. The app never sends data anywhere. There is no network code in the app.
3. Losing a PIN or a fingerprint enrollment never locks a user out of their own vault.
4. Every change to the crypto or the file formats is written down here first.

## Primitives

| Purpose | Primitive | Where |
| --- | --- | --- |
| Vault encryption | AES-256-GCM, 96-bit random IV per record | `aesGcmEncrypt` in `src/crypto/vaultCrypto.ts` |
| Password stretching | PBKDF2-HMAC-SHA256, 120,000 iterations, 16-byte salt, 32-byte output | `deriveKeyFromPassword` |
| Randomness | `expo-crypto` `getRandomBytes` (platform CSPRNG) | `randomBytesSecure` |
| Password check | GCM-encrypted constant `password_pro_v1_verifier` | `unwrapDataKey` |
| PIN / pattern check | PBKDF2-SHA256, 200,000 iterations, 16-byte salt, constant-time compare | `createQuickVerifier`, `verifyQuickSecret` |
| Data key at rest (quick unlock) | `expo-secure-store` (Android Keystore), `WHEN_UNLOCKED_THIS_DEVICE_ONLY` | `src/storage/secure.ts` |

Libraries: `@noble/ciphers` for AES-GCM and `@noble/hashes` for PBKDF2 and SHA-256. Both
are pure JavaScript, audited, and have no native build step, which keeps the app inside
Expo's managed workflow.

## Key hierarchy

```
master password
      │  PBKDF2-SHA256, 120k iterations, random 16-byte salt
      ▼
  derived key (32 bytes)
      │
      ├── wraps ──▶ data key (32 random bytes)   ← AES-256-GCM
      │
      └── encrypts ─▶ verifier constant          ← AES-256-GCM
                          │
                          ▼
                   "is this password right?" check

  data key
      │  AES-256-GCM, fresh 96-bit IV per record
      ▼
  each vault entry (JSON: platform, username, password, link, notes, timestamps)
```

The data key is generated once, when the vault is created, and it is what actually
encrypts entries. Changing the master password only re-wraps the data key, so entries do
not have to be re-encrypted. It also means an old backup still needs the password it was
exported with.

## Unlock flows

**Master password**

1. Read `wrapped_key.json`: KDF parameters, salt, wrapped data key, verifier.
2. Derive the key with the stored iteration count.
3. Decrypt the verifier. A GCM tag failure or a mismatched plaintext means a wrong
   password, and nothing else is attempted.
4. Decrypt the wrapped data key, check that it is 32 bytes, load and decrypt entries.
5. Store the data key in the secure store so quick unlock can use it later.

**PIN or pattern**

1. Compare the entered secret against the stored verifier hash in constant time.
2. On a match, read the data key from the secure store and continue as above.

**Biometrics**

1. `LocalAuthentication.authenticateAsync` with `disableDeviceFallback: true` and
   `biometricsSecurityLevel: 'strong'`. The phone's screen PIN or pattern is never
   accepted as a substitute, and weak biometric classes are rejected.
2. On success, read the data key from the secure store.

**Failed attempts.** The counter lives in `meta.json`. The first five failures are free;
after that the delay doubles from 30 seconds up to a 10-minute cap. The counter resets
after a successful unlock. This throttles someone tapping at the lock screen. It does not
throttle an attacker who already has a copy of the files, which is why the master
password has to be strong.

**Auto-lock.** Leaving the app records a timestamp. Coming back after more than the
configured delay clears the data key from memory and returns to the lock screen. The
delay defaults to 30 seconds and can be set from 10 to 600.

## What is stored in the clear

`meta.json` holds settings, quick unlock flags, the PIN and pattern verifiers, the failed
attempt counter, and the lockout deadline. `vault.json` holds one record per entry with
the record id, IV, ciphertext, and created/updated timestamps. So someone with the files
can see how many entries exist and when they changed, but not what they are.

Entry contents are always inside the GCM ciphertext.

## Threat model

**Protected against**

- Someone who gets a copy of the vault files but not the master password.
- Someone who picks up an unlocked phone after the auto-lock delay has passed.
- Screenshot and screen recording capture on Android.
- A password left on the clipboard, which is wiped after 30 seconds.
- A malicious app reading the vault through normal Android file access, since the files
  live in the app's private storage.

**Not protected against**

- A weak or reused master password. This is the main risk. PBKDF2 at 120k iterations is
  below the 600,000 OWASP recommends for this construction, chosen so unlock stays
  usable on low-end phones with a pure-JS KDF. The password itself has to make up for it.
- A rooted or compromised device, a hostile accessibility service, or malware with the
  app's privileges. Once the vault is unlocked, decrypted entries are plain strings in
  memory.
- A copied `meta.json` plus a short numeric PIN. The verifier is a PBKDF2 hash of the PIN,
  so a 4-digit PIN is attackable offline. The data key in the Keystore-backed secure
  store is a separate barrier, and it is why the PIN alone does not decrypt the vault
  file, but a PIN should never be treated as a second master password.
- Backups stored in a public place. An exported backup is only as strong as the master
  password that encrypted it.
- Shoulder surfing, or a camera pointed at the screen while the vault is open.

## Engineering rules

- Never log, print, or include a secret in an error message.
- Never write a plaintext vault to disk, not even temporarily. The backup path encrypts
  before the file is written.
- Any change to `VERIFIER_PLAINTEXT`, the backup format id, or the KDF parameter names
  needs a migration path, because it locks existing vaults out.
- Compare secret material in constant time (`verifyQuickSecret`).
- Keep the app free of network code. A single `fetch` would break the privacy claim in the
  README.

## Reporting a problem

See [SECURITY.md](../SECURITY.md) in the repository root.
