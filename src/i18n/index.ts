import en from './en.json';
import id from './id.json';
import type { Locale, LocalizedText } from '../types/echo';

export const dictionaries = { en, id } as const;

export function getLocalizedText(text: LocalizedText, locale: Locale): string {
  return text[locale] || text.en;
}
