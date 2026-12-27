import type { Locale } from '../types/echo';

const LOCALE_KEY = 'guechoes:locale';

export function loadLocale(): Locale {
  try {
    const saved = window.localStorage.getItem(LOCALE_KEY);
    return saved === 'id' ? 'id' : 'en';
  } catch {
    return 'en';
  }
}

export function saveLocale(locale: Locale): void {
  try {
    window.localStorage.setItem(LOCALE_KEY, locale);
  } catch {
    // Ignore storage errors (e.g., private browsing quota)
  }
}
