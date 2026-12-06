// Modular i18n loader with strict English fallback for any untranslated key

import { en, type I18nKey } from './en.ts';
import { si } from './si.ts';
import { ta } from './ta.ts';

export type { I18nKey };
export type LocaleCode = 'en' | 'si' | 'ta';

export interface LocaleOption {
  code: LocaleCode;
  nativeName: string;
}

export const SUPPORTED_LOCALES: readonly LocaleOption[] = [
  { code: 'en', nativeName: 'English' },
  { code: 'si', nativeName: 'සිංහල (Sinhala)' },
  { code: 'ta', nativeName: 'தமிழ் (Tamil)' }
];

const DICTIONARIES: Record<LocaleCode, Partial<Record<I18nKey, string>>> = {
  en,
  si,
  ta
};

let activeLocale: LocaleCode = 'en';

export function setLocale(code: string): LocaleCode {
  if (code === 'en' || code === 'si' || code === 'ta') {
    activeLocale = code;
  } else {
    activeLocale = 'en';
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = activeLocale;
  }
  return activeLocale;
}

export function getLocale(): LocaleCode {
  return activeLocale;
}

export function t(key: I18nKey, localeOverride?: LocaleCode): string {
  const loc = localeOverride ?? activeLocale;
  return DICTIONARIES[loc]?.[key] ?? en[key] ?? key;
}
