// main.tsx: the starting point of the app. The browser runs this file first.
//
// Step by step:
//   1. Load the fonts (only the alphabets we need: Latin, Sinhala, Tamil).
//   2. Load the page styles.
//   3. Start the translation system.
//   4. Draw the App inside <div id="root"> in index.html.

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

// Step 1: fonts. Each file adds one alphabet in one weight (400 = normal, 700 = bold).
// They are bundled with the app, so text looks right even on phones
// that have no Sinhala or Tamil fonts installed (NFR-10).
import '@fontsource/noto-sans/latin-400.css';
import '@fontsource/noto-sans/latin-700.css';
import '@fontsource/noto-sans-sinhala/sinhala-400.css';
import '@fontsource/noto-sans-sinhala/sinhala-700.css';
import '@fontsource/noto-sans-tamil/tamil-400.css';
import '@fontsource/noto-sans-tamil/tamil-700.css';

// Step 2: styles.
import './styles.css';

// Step 3: translations (this import runs the setup code in i18n.ts).
import './lib/i18n';

import App from './App';

// Step 4: find the empty <div id="root"> and draw the app inside it.
const rootElement = document.getElementById('root');
if (!rootElement) {
  // This only happens if index.html is broken, so fail loudly.
  throw new Error('Could not find the <div id="root"> element in index.html');
}

createRoot(rootElement).render(
  // StrictMode runs extra checks during development to catch common React mistakes.
  <StrictMode>
    <App />
  </StrictMode>,
);
