# Security policy

Vayl stores passwords, so reports about its crypto, its key handling, or the way it keeps
secrets on disk are taken seriously.

## Reporting a vulnerability

Please do not open a public issue for a security problem.

- Use GitHub's private reporting: the **Security** tab of this repository, then
  **Report a vulnerability**.
- Include what you found, the steps to reproduce it, and what an attacker could do with
  it. A proof of concept helps a lot.

You can expect an acknowledgement, an assessment of the impact, and a note when a fix
ships. Please give a reasonable window to release a fix before publishing details.

## Scope

In scope:

- The crypto in `src/crypto/` and the key handling in `src/storage/` and
  `src/context/VaultContext.tsx`
- Ways to read vault contents without the master password
- Ways to bypass the lock screen, the lockout delay, or the biometric check
- Leaks of secrets to logs, the clipboard, backups, or the file system

Out of scope:

- A weak or reused master password chosen by the user
- A rooted, jailbroken, or otherwise compromised device
- Attacks that need the device unlocked and the vault already open
- Missing features such as autofill, sync, or a browser extension

## Design background

[docs/SECURITY.md](docs/SECURITY.md) explains the key hierarchy, the unlock flows, and
the known limitations. Read it before reporting something that is documented there as a
deliberate trade-off.
