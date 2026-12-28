import { watch } from 'vue'
import { createI18n } from 'vue-i18n'

import en from './locales/en'
import ko from './locales/ko'

/**
 * Type-safe i18n configuration (vue-i18n, Composition API mode).
 *
 * - Messages live in `./locales/<code>/<domain>.json`, grouped per language.
 *   Each file's name is its top-level namespace (e.g. `nav.json` → `t('nav.home')`);
 *   `common.json` holds strings shared across domains. A per-locale `index.ts`
 *   barrel composes the domain files into one message object.
 * - `locales/ko` defines the message schema for type-safe keys (see `i18n.d.ts`),
 *   so every locale must stay structurally in sync with it.
 * - Add a new language by creating `./locales/<code>/` (mirroring `ko/`), importing
 *   its barrel here, and adding the code to `SUPPORTED_LOCALES` + `LOCALE_LABELS`.
 */

export const SUPPORTED_LOCALES = ['ko', 'en'] as const
export type Locale = (typeof SUPPORTED_LOCALES)[number]

/** Locale used when nothing is stored and the browser language is unsupported. */
export const DEFAULT_LOCALE: Locale = 'ko'
/** Locale used to fill in any key missing from the active locale. */
export const FALLBACK_LOCALE: Locale = 'en'

/** Native language names — shown untranslated in the locale switcher. */
export const LOCALE_LABELS: Record<Locale, string> = {
  ko: '한국어',
  en: 'English',
}

const STORAGE_KEY = 'locale'

function isSupported(value: string | null | undefined): value is Locale {
  return value != null && (SUPPORTED_LOCALES as readonly string[]).includes(value)
}

/** Resolve the initial locale: stored choice → browser language → default. */
export function detectLocale(): Locale {
  const stored = localStorage.getItem(STORAGE_KEY)
  if (isSupported(stored)) return stored

  const fromNavigator = navigator.language.split('-')[0]
  if (isSupported(fromNavigator)) return fromNavigator

  return DEFAULT_LOCALE
}

export const i18n = createI18n({
  legacy: false, // Composition API mode — required for `useI18n()` in <script setup>.
  locale: detectLocale(),
  fallbackLocale: FALLBACK_LOCALE,
  messages: { ko, en },
})

// Reflect the initial locale on <html lang> for a11y/SEO.
document.documentElement.lang = i18n.global.locale.value

// Persist + reflect on every locale change — no matter who changes it (the locale
// switcher just calls `setLocale`; this keeps localStorage/<html lang> in sync).
watch(i18n.global.locale, (locale) => {
  localStorage.setItem(STORAGE_KEY, locale)
  document.documentElement.lang = locale
})

/** Switch the active locale programmatically (persistence handled by the watcher above). */
export function setLocale(locale: Locale): void {
  i18n.global.locale.value = locale
}
