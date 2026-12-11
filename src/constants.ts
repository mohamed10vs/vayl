/**
 * Shared app-wide numbers.
 *
 * Keeping them in one place means the settings screens, the auto-lock timer and
 * the lockout logic cannot drift apart.
 */

/** Lock the vault this long after the app leaves the foreground. */
export const DEFAULT_AUTO_LOCK_SECONDS = 30;

/** Accepted range for the auto-lock setting, in seconds. */
export const MIN_AUTO_LOCK_SECONDS = 10;
export const MAX_AUTO_LOCK_SECONDS = 600;

/** Master password length rules shown and enforced during setup. */
export const MIN_MASTER_PASSWORD_LENGTH = 10;
export const RECOMMENDED_MASTER_PASSWORD_LENGTH = 14;

/** Quick unlock secrets: 4 to 8 digits for a PIN, at least 4 dots for a pattern. */
export const MIN_PIN_LENGTH = 4;
export const MAX_PIN_LENGTH = 8;
export const MIN_PATTERN_DOTS = 4;

/** Failed unlocks allowed before the increasing delay starts. */
export const LOCKOUT_THRESHOLD = 5;

/** First lockout delay, doubled on every further failure, capped at the maximum. */
export const LOCKOUT_BASE_MS = 30_000;
export const LOCKOUT_MAX_MS = 10 * 60_000;

/** A copied password is wiped from the clipboard after this long. */
export const CLIPBOARD_CLEAR_MS = 30_000;

/** How long the "copied" checkmark stays on screen. */
export const COPIED_FEEDBACK_MS = 1_500;
