// App.tsx: the placeholder home page (issue #1).
//
// It shows:
//   - the app name as the main heading,
//   - a "coming soon" line,
//   - a language switch with three buttons: සිංහල / தமிழ் / English.
// Real screens (login, events, guests...) replace this in later features.

import { useTranslation } from 'react-i18next';
import { SUPPORTED_LANGUAGES } from './lib/i18n';

export default function App() {
  // t('some.key') gives the text for the current language.
  // i18n lets us read and change the current language.
  const { t, i18n } = useTranslation();

  // The language actually in use right now ("si", "ta" or "en").
  const currentLanguage = i18n.resolvedLanguage;

  return (
    // <main> tells screen readers "this is the main content of the page".
    <main className="page">
      <h1 data-testid="app-title">{t('app.name')}</h1>
      <p data-testid="coming-soon">{t('home.comingSoon')}</p>

      {/* The language switch. role="group" + aria-labelledby makes screen readers
          announce it as one group called "Language" (in the current language). */}
      <div className="language-switch" role="group" aria-labelledby="language-switch-label">
        <span id="language-switch-label" className="language-switch__label">
          {t('language.label')}
        </span>

        {SUPPORTED_LANGUAGES.map((language) => (
          <button
            key={language.code}
            type="button"
            // lang tells screen readers which language this button's own text is in.
            lang={language.code}
            // aria-pressed="true" tells screen readers which language is selected.
            aria-pressed={currentLanguage === language.code}
            data-testid={`language-${language.code}`}
            // When tapped: switch the whole app to this language (and remember it).
            onClick={() => void i18n.changeLanguage(language.code)}
          >
            {language.nativeName}
          </button>
        ))}
      </div>
    </main>
  );
}
