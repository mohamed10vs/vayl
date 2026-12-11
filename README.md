# Vayl

An offline password vault for Android, built with Expo and React Native in TypeScript.

Vayl keeps every password on the device, encrypted with a key that only your master
password can unlock. There is no account, no sync server, and no network call in the
app code. Your vault works in airplane mode, and nothing leaves the phone unless you
export an encrypted backup yourself.

<p align="center">
  <img src="assets/icon.png" width="96" alt="Vayl app icon" />
</p>

## Contents

- [Features](#features)
- [Security model](#security-model)
- [How the vault is stored](#how-the-vault-is-stored)
- [Project structure](#project-structure)
- [Requirements](#requirements)
- [Getting started](#getting-started)
- [Development build](#development-build)
- [Building an APK or AAB with EAS](#building-an-apk-or-aab-with-eas)
- [Backups](#backups)
- [Scripts](#scripts)
- [Known limitations](#known-limitations)
- [Privacy](#privacy)

## Features

- **Encrypted local vault.** AES-256-GCM with a random 256-bit data key, a unique IV
  per record, and a master password that wraps that key. See
  [docs/SECURITY.md](docs/SECURITY.md) for the full design.
- **Mandatory master password.** No way to skip it, and no recovery path if it is lost.
- **Optional quick unlock:** PIN (4 to 8 digits), dot pattern (4 or more dots), or
  fingerprint / face unlock through strong device biometrics. The master password always
  works, so a forgotten PIN never locks you out of your own vault.
- **Auto-lock.** The vault re-locks when you return to the app after more than 30 seconds
  away. The delay is configurable from 10 to 600 seconds.
- **Screenshot and screen recording blocking** on Android (`FLAG_SECURE` via
  `expo-screen-capture`).
- **Failed unlock throttling.** Five free attempts, then an increasing delay that doubles
  from 30 seconds and caps at 10 minutes.
- **Clipboard hygiene.** A copied password is wiped from the clipboard after 30 seconds.
- **Encrypted backups.** Export a single encrypted file, import it on another device.
- **Organized by platform.** Entries group under the site they belong to, with an icon set
  that ships with the app and no lookup over the network.
- **Password generator.** 8 to 64 characters, choose the character classes, unbiased
  sampling, at least one character from every class you pick.
- **Dark UI, English only, one accent color.** No tracking SDKs, no analytics.

## Security model

Short version: the vault file is only readable with a key derived from your master
password, and that key never leaves the device unencrypted.

| Layer | What it does |
| --- | --- |
| Data key | 32 random bytes from `expo-crypto` (`getRandomBytes`), generated once when the vault is created |
| Vault records | Every entry is JSON, encrypted with AES-256-GCM under the data key, with a fresh 96-bit IV per record |
| Master password | Stretched with PBKDF2-SHA256 (120,000 iterations, 16-byte random salt) and used to wrap the data key |
| Password check | A known constant is encrypted with the same derived key, so a wrong password is rejected before anything is decrypted |
| Quick unlock | The data key is kept in `expo-secure-store` (Android Keystore) and released only after the PIN, pattern, or a strong biometric check succeeds |
| Biometrics | `expo-local-authentication` with `disableDeviceFallback: true` and `biometricsSecurityLevel: 'strong'`, so the phone's screen PIN can never stand in for a fingerprint |
| Backup | One file encrypted with AES-256-GCM under a key derived from the master password with a separate salt |

Changing the master password re-wraps the same data key, so existing entries are not
re-encrypted and older backups keep needing the password they were made with.

Full detail, including what this design does and does not protect against, is in
[docs/SECURITY.md](docs/SECURITY.md).

## How the vault is stored

Everything lives in the app's private directory (`documentDirectory/vault/`):

| File | Contents |
| --- | --- |
| `wrapped_key.json` | KDF parameters, salt, the wrapped data key, and the password verifier |
| `vault.json` | One encrypted record per entry: record id, IV, ciphertext, timestamps |
| `meta.json` | App settings in plain text: auto-lock seconds, quick unlock flags, PIN and pattern verifiers, failed attempt counter |

Entry contents (platform, username, password, notes, link) are always encrypted. What is
visible in plain text is the number of entries, their record ids and timestamps, and your
settings. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the module map and the
unlock flows.

## Project structure

```
.
├── App.tsx                  # Root component, splash, lock gate, navigation stack
├── app.json                 # Expo config (name, icons, plugins, Android package)
├── eas.json                 # EAS build profiles (preview APK, production AAB)
├── assets/                  # Icon, adaptive icon, splash image
├── docs/
│   ├── ARCHITECTURE.md      # Modules, data flow, unlock flows, file formats
│   └── SECURITY.md          # Crypto design, threat model, limitations
├── src/
│   ├── constants.ts         # Shared numbers (auto-lock, lockout, clipboard)
│   ├── navigation.ts        # Typed route params for the stack
│   ├── theme.ts             # Colors, radii, spacing
│   ├── types.ts             # Vault, key file, and meta types
│   ├── crypto/
│   │   └── vaultCrypto.ts   # AES-GCM, PBKDF2, wrapping, backup, encoding helpers
│   ├── storage/
│   │   ├── db.ts            # Encrypted files on disk
│   │   └── secure.ts        # Data key in SecureStore
│   ├── utils/
│   │   ├── password.ts      # Generator and strength meter
│   │   └── platform.ts      # Platform detection, grouping keys, icon set
│   ├── context/
│   │   └── VaultContext.tsx # Unlock, entries, settings, backups, lockout state
│   ├── components/
│   │   ├── Screen.tsx
│   │   ├── IconBadge.tsx
│   │   └── PasswordField.tsx
│   └── screens/
│       ├── SetupScreen.tsx
│       ├── LockScreen.tsx
│       ├── HomeScreen.tsx
│       ├── PlatformScreen.tsx
│       ├── AddEditScreen.tsx
│       └── SettingsScreen.tsx
└── tsconfig.json            # Strict TypeScript, `@/*` path alias
```

## Requirements

- Node.js 18 or newer (20 recommended)
- npm
- An Android device or emulator, or a development build
- An Expo account, only if you build with EAS

## Getting started

```bash
npm install
npm start          # or: npx expo start
```

Then open the app on an Android device with Expo Go, or press `a` for an emulator.

Some protections only behave fully in a development or production build, because Expo Go
cannot apply them: screenshot blocking is the main one. For anything security related, use
a development build.

```bash
npm run typecheck  # TypeScript, strict mode, no emit
```

## Development build

A development build is the recommended way to test biometrics and screen capture
blocking:

```bash
npx expo install expo-dev-client
npm run android
```

## Building an APK or AAB with EAS

```bash
npm install -g eas-cli
eas login
eas build -p android --profile preview      # installable .apk
eas build -p android --profile production   # .aab for the Play Store
```

The project id in `app.json` (`extra.eas.projectId`) links this checkout to the existing
EAS project. If you fork the repository and build under your own account, run
`eas build:configure` and commit the new id.

The Android package name is `com.passwordpro.app`. It keeps the identity of the app as it
was first published, so builds update in place instead of installing alongside. Renaming
it makes Android treat the app as a different application.

## Backups

- **Export** writes one JSON file encrypted with AES-256-GCM under a key derived from your
  master password. The app names it `vayl-backup-YYYY-MM-DD.vayl`.
- **Import** decrypts that file, generates a brand new data key on the current device, and
  replaces the local vault with the imported entries. Quick unlock has to be set up again
  after an import.
- The file format id inside the backup is still `password-pro-backup`, from the app's
  original name, so backups exported before the rename keep importing.
- Import accepts any file the picker returns, so an older `.ppvault` export works too.

Treat an exported backup like the vault itself: it is only as strong as the master
password protecting it, and anyone who has the file can attack that password offline.

## Scripts

| Script | What it does |
| --- | --- |
| `npm start` | Start the Expo dev server |
| `npm run android` | Build and run on Android (development build) |
| `npm run ios` | Build and run on iOS |
| `npm run web` | Start the web target (for quick UI checks, not a supported platform) |
| `npm run typecheck` | `tsc --noEmit` in strict mode |
| `npm run lint` | Alias of `typecheck` |

## Known limitations

- **Master password strength matters more than usual.** The KDF runs 120,000 PBKDF2-SHA256
  iterations, below the 600,000 OWASP suggests for that construction, because a pure-JS
  KDF has to stay usable on low-end phones. A short or reused master password is the
  weakest link in the design.
- **A 4-digit PIN is a convenience, not a second password.** The PIN verifier is a
  200,000-iteration PBKDF2 hash in `meta.json`. If someone copies the app's files off the
  device, that hash can be attacked offline. The data key itself still sits in the
  Keystore-backed secure store, so the PIN alone does not decrypt the vault file.
- **No autofill service, no browser integration, no sync.** Entries are copied by hand.
- **Android only.** The iOS target builds but has not been tested.
- **Not independently audited.** Treat it as a solid personal project, not a vetted
  product. See [docs/SECURITY.md](docs/SECURITY.md).

## Privacy

No accounts, no analytics, no crash reporting, no network requests in the app code. The
only data that leaves the device is what you export yourself.

## License

All rights reserved. This repository is not licensed for reuse. Ask the author before
copying or redistributing any part of it.
