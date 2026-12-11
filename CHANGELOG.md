# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses semantic
versioning once it is published.

## [Unreleased]

### Added

- English documentation: rewritten `README.md`, plus `docs/ARCHITECTURE.md` and
  `docs/SECURITY.md` covering the crypto design, the threat model, and the file formats.
- `src/constants.ts` for the timing and length values that were repeated across screens.
- `src/navigation.ts` with typed route params, so screens no longer use `any` for
  navigation and route objects.
- `npm run typecheck` script and a CI workflow that runs it on every push and pull
  request.
- `SECURITY.md` with the vulnerability reporting policy, `.editorconfig`.

### Fixed

- Password strength labels showed mojibake instead of text. They now read
  Very weak, Weak, Fair, Strong, Very strong.
- Biometric prompts, cancel label, and error messages in the vault context were mojibake
  and are now English.
- The settings footer was double-encoded UTF-8 (`â€”`, `Â©`).
- Platform matching treated single-letter keywords as substrings, so a name such as
  "Box" resolved to the X platform. Keywords now match whole words.
- Domain grouping put `shop.example.co.uk` under `co.uk`; common two-label suffixes are
  handled now.
- `utf8Encode`/`utf8Decode` fell back to the deprecated `escape`/`unescape` pair, which
  mangles non-Latin-1 text. Both fallbacks are full UTF-8 codecs now.
- The platform screen left clipboard and "copied" timers running after unmount.
- UTF-8 byte order marks at the top of several source files.
- The lockout comment described delays the code did not produce.

### Changed

- Package name is `vayl` instead of `password-pro`, with a description, repository,
  author, license, and Node engine field.
- The platform keyword list no longer contains Arabic aliases, matching the English-only
  UI. The UI was already English, so this only affects typed input.

## [1.0.0]

### Added

- Master password vault with AES-256-GCM records under a wrapped 256-bit data key.
- Quick unlock with PIN, dot pattern, or strong biometrics.
- Auto-lock, screenshot blocking, failed attempt throttling, clipboard wipe.
- Encrypted backup export and import.
- Platform grouping, password generator, dark UI, app icon and splash.
