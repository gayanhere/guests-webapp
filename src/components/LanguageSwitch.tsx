// LanguageSwitch.tsx: the සිංහල / தமிழ் / English buttons shown at the top of every page.
//
// Tapping a button switches the whole app to that language and remembers the choice (NFR-10).
// Accessibility (NFR-12): the buttons form one labelled group, each button says which language
// its own text is in (lang), and aria-pressed tells screen readers which one is selected.

import { useTranslation } from 'react-i18next';
import { SUPPORTED_LANGUAGES } from '../lib/i18n';

export function LanguageSwitch() {
  const { t, i18n } = useTranslation();
  // The language shown right now ("si", "ta" or "en").
  const currentLanguage = i18n.resolvedLanguage;

  return (
    <div className="language-switch" role="group" aria-labelledby="language-switch-label">
      <span id="language-switch-label" className="language-switch__label">
        {t('language.label')}
      </span>

      {SUPPORTED_LANGUAGES.map((language) => (
        <button
          key={language.code}
          type="button"
          lang={language.code}
          aria-pressed={currentLanguage === language.code}
          data-testid={`language-${language.code}`}
          onClick={() => void i18n.changeLanguage(language.code)}
        >
          {language.nativeName}
        </button>
      ))}
    </div>
  );
}
