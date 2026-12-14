import { APP_VERSION } from './version'

const SEEN_KEY = 'kharcha:seen-version'

/**
 * Version to tell the user about, or null when there is nothing new.
 * A first install only records the version, so the popup shows only after
 * a newer version arrives.
 */
export function pendingVersion(): string | null {
  try {
    const seen = localStorage.getItem(SEEN_KEY)
    if (seen === null) {
      localStorage.setItem(SEEN_KEY, APP_VERSION)
      return null
    }
    return seen === APP_VERSION ? null : APP_VERSION
  } catch {
    return null
  }
}

/** Remember the version, so its popup does not show again. */
export function markVersionSeen(version: string): void {
  try {
    localStorage.setItem(SEEN_KEY, version)
  } catch {
    // Storage can be blocked. The popup then shows again next time.
  }
}
