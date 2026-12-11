# Architecture

Vayl is a single-screen-at-a-time Expo app. This note maps the modules, the state flow,
and the on-disk formats so a change can be made without reading every file.

## Layers

```
screens/          UI: setup, lock, vault list, platform list, add/edit, settings
   │  useVault()
context/          VaultContext: the only place that holds the data key in memory
   │
crypto/           AES-GCM, PBKDF2, key wrapping, backups, byte/base64 helpers
storage/          db.ts: encrypted files on disk   secure.ts: data key in SecureStore
   │
constants.ts      shared numbers   navigation.ts   typed route params   theme.ts   colors
```

Rules of thumb:

- **Screens never touch crypto.** They call `useVault()`.
- **`VaultContext` never touches the UI.** It returns data and throws typed errors.
- **`crypto/` is pure.** No React, no file system, no platform APIs except `expo-crypto`
  for random bytes. That keeps it testable and makes the security review small.

## App start

`App.tsx` runs a short animated splash, then picks one of four states from
`VaultContext`:

| State | Screen |
| --- | --- |
| `!ready` | Spinner while files are read |
| `!initialized` | `SetupScreen` (create the vault, then optional quick unlock) |
| `locked` | `LockScreen` (biometric, PIN, pattern, or master password) |
| ready and unlocked | `NavigationContainer` with the stack: Home, Platform, AddEdit, Settings |

The provider also turns on `ScreenCapture.preventScreenCaptureAsync()` for the lifetime of
the app.

## Vault state

`VaultContext` holds:

- `ready`, `initialized`, `locked`, `meta`, `entries`
- `dataKeyRef`: the 32-byte data key, in a ref so it never lands in React state
- `backgroundAtRef`: when the app last went to the background, used for auto-lock
- biometric availability and the display name of the enrolled method

Every mutation (`addEntry`, `updateEntry`, `deleteEntry`) builds the next entry array,
encrypts it through `saveVault`, and only then updates state. A failed write leaves the
previous vault intact.

## Route params

`src/navigation.ts` declares the stack:

| Route | Params |
| --- | --- |
| `Home` | none |
| `Platform` | `platformKey`, optional `platformName` |
| `AddEdit` | optional `entryId` (edit), optional `platformName` and `link` (prefill) |
| `Settings` | none |

## Platform grouping

`src/utils/platform.ts` maps a typed name or link to a platform definition:

1. Parse a hostname out of the input (`extractDomain`), accepting a full URL or a bare
   domain.
2. Match it against the bundled platform list, then against the keyword list using
   whole-word matching so a one-letter alias such as `x` does not match every name that
   contains it.
3. Otherwise derive a name from the domain and pick a stable color from a hash of the key.

Entries group by `platformKey`, which is the registrable domain (`tiktok.com`,
`example.co.uk`) or the lowercase name when there is no link. The icon set ships with the
app; nothing is fetched.

## File formats

All files sit in `documentDirectory/vault/`.

`wrapped_key.json`

```json
{
  "version": 1,
  "kdf": { "algo": "pbkdf2-sha256", "iterations": 120000, "saltB64": "…" },
  "wrappedDataKeyB64": "…",
  "wrapIvB64": "…",
  "verifierB64": "…",
  "verifierIvB64": "…"
}
```

`vault.json`

```json
{
  "version": 1,
  "records": [
    { "id": "…", "ivB64": "…", "cipherB64": "…", "createdAt": 0, "updatedAt": 0 }
  ]
}
```

`meta.json`

```json
{
  "version": 1,
  "createdAt": 0,
  "autoLockSeconds": 30,
  "hasPin": false,
  "hasPattern": false,
  "biometricEnabled": false,
  "pinVerifier": { "saltB64": "…", "hashB64": "…", "iterations": 200000 },
  "patternVerifier": { "saltB64": "…", "hashB64": "…", "iterations": 200000 },
  "failedAttempts": 0,
  "lockUntil": null
}
```

Backup file

```json
{
  "format": "password-pro-backup",
  "version": 1,
  "kdf": { "algo": "pbkdf2-sha256", "iterations": 120000, "saltB64": "…" },
  "ivB64": "…",
  "cipherB64": "…"
}
```

The plaintext inside a backup is the whole `VaultData` object, so an import restores
entries without needing the original device's data key. `format` keeps its original value
for compatibility with backups exported before the app was renamed to Vayl.

## Where to change what

| Task | File |
| --- | --- |
| New screen | `src/screens/`, register the route in `src/navigation.ts` and `App.tsx` |
| New setting | `src/types.ts` (`Meta`), `src/context/VaultContext.tsx`, `SettingsScreen.tsx` |
| Crypto parameter | `src/crypto/vaultCrypto.ts`, then update `docs/SECURITY.md` and the migration notes |
| New platform icon | `src/utils/platform.ts` |
| Colors or spacing | `src/theme.ts` |
| Timing constants | `src/constants.ts` |
