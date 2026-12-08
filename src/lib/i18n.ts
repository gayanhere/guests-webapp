// i18n.ts: translation setup ("i18n" is short for "internationalisation").
//
// What it does, in plain words:
//   1. Loads all on-screen text from src/locales/en.json, si.json and ta.json.
//   2. On the first visit, picks the language from the browser's setting.
//   3. Remembers the user's choice (in the browser's localStorage) for next time.
//   4. Keeps the page's lang attribute ("en" / "si" / "ta") and the tab title in step,
//      so screen readers pronounce the text correctly (NFR-10, NFR-12).
//
// NOTE: the Sinhala and Tamil texts are drafts. They must be reviewed by native
// speakers before release (test plan exit criterion X-09).

import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

import en from '../locales/en.json';
import si from '../locales/si.json';
import ta from '../locales/ta.json';

// The three languages the app supports, with each name written in its own script.
// The order here is the order of the buttons in the language switch.
export const SUPPORTED_LANGUAGES = [
  { code: 'si', nativeName: 'සිංහල' },
  { code: 'ta', nativeName: 'தமிழ்' },
  { code: 'en', nativeName: 'English' },
] as const;

// A type that only allows 'si', 'ta' or 'en' (TypeScript will reject anything else).
export type LanguageCode = (typeof SUPPORTED_LANGUAGES)[number]['code'];

// The key name used to remember the chosen language in the browser.
export const LANGUAGE_STORAGE_KEY = 'language';

// Step 1: whenever the language changes, update the page's lang attribute and title.
// We use resolvedLanguage (the language actually SHOWN: "si", "ta" or "en"), not the raw
// browser value. Example: a Sinhala phone reports "si-LK" and a French one "fr"; the page
// must say lang="si" for the first and lang="en" for the second (it falls back to English).
i18n.on('languageChanged', () => {
  document.documentElement.lang = i18n.resolvedLanguage ?? 'en';
  document.title = i18n.t('app.name');
});

// Step 2: start the translation library.
void i18n
  // Plug-in that guesses the language from the browser and remembers the choice.
  .use(LanguageDetector)
  // Plug-in that connects the translation library to React screens.
  .use(initReactI18next)
  .init({
    // All texts are bundled with the app (no extra downloads).
    resources: {
      en: { translation: en },
      si: { translation: si },
      ta: { translation: ta },
    },
    // Only these languages are allowed. Anything else falls back to English.
    supportedLngs: SUPPORTED_LANGUAGES.map((language) => language.code),
    fallbackLng: 'en',
    // Treat "si-LK" (Sinhala, Sri Lanka) as plain "si", and "ta-LK" as "ta".
    load: 'languageOnly',
    detection: {
      // First look for a saved choice, then at the browser's language setting.
      order: ['localStorage', 'navigator'],
      // Save the choice in localStorage under the key "language".
      caches: ['localStorage'],
      lookupLocalStorage: LANGUAGE_STORAGE_KEY,
    },
    interpolation: {
      // React already protects against harmful HTML in text, so don't escape twice.
      escapeValue: false,
    },
  });

export default i18n;
