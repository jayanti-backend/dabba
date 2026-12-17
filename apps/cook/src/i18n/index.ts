import { useSyncExternalStore } from 'react';
import { en, type MessageKey } from './en';
import { hi } from './hi';

export type Locale = 'en' | 'hi';
export const LOCALES: Record<Locale, { label: string; table: Partial<Record<MessageKey, string>> }> = {
  en: { label: 'English', table: en },
  hi: { label: 'हिन्दी', table: hi },
};
export type { MessageKey };

const STORAGE_KEY = 'dabba_locale';
const listeners = new Set<() => void>();

function initialLocale(): Locale {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'hi') return saved;
  } catch {
    /* storage unavailable */
  }
  return 'en';
}

let current: Locale = initialLocale();

export function getLocale(): Locale {
  return current;
}

/** A11Y-10: keep <html lang> in sync with the UI language. */
export function setLocale(locale: Locale) {
  current = locale;
  document.documentElement.lang = locale;
  try {
    localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l());
}

export function useLocale(): Locale {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    getLocale,
    getLocale,
  );
}

type Vars = Record<string, string | number>;

function interpolate(s: string, vars?: Vars): string {
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

export function t(key: MessageKey, vars?: Vars): string {
  return interpolate(LOCALES[current].table[key] ?? en[key], vars);
}

/** Plural lookup: tp('meals.count', 3) → "3 meals" (keys `<base>.one` / `<base>.other`). */
export function tp(base: 'meals.count', n: number): string {
  const rule = new Intl.PluralRules(current).select(n) === 'one' ? 'one' : 'other';
  return t(`${base}.${rule}` as MessageKey, { n });
}
