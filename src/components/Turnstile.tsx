// Turnstile.tsx: the CAPTCHA ("are you human?") check from Cloudflare (NFR-05).
//
// How it works, in plain words:
//   1. We load Cloudflare's Turnstile script (once per page).
//   2. It draws a small box in this component. For normal users it usually passes by itself.
//   3. When it passes, Cloudflare gives us a one-time token. We hand it to the form (onToken).
//   4. The form sends that token to Supabase with the sign-up / login / reset request, and
//      Supabase checks it with Cloudflare. No valid token → the request is refused.
//
// A token works only ONCE. After each attempt, the form re-creates this component
// (by changing its "key"), which gets a fresh token.
//
// The site key is public by design. The matching SECRET key lives only in Supabase's settings.

import { useEffect, useRef } from 'react';

// The address of Cloudflare's Turnstile script. "render=explicit" = we decide where to draw it.
const TURNSTILE_SCRIPT_URL =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

// What the Turnstile script adds to the page (only the parts we use).
interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      callback: (token: string) => void;
      'expired-callback': () => void;
      'error-callback': () => void;
      language: string;
    },
  ) => string;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

// Loads the script once and shares the result with every Turnstile box on the page.
let scriptPromise: Promise<TurnstileApi> | undefined;

function loadTurnstile(): Promise<TurnstileApi> {
  scriptPromise ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = TURNSTILE_SCRIPT_URL;
    script.async = true;
    script.onload = () =>
      window.turnstile ? resolve(window.turnstile) : reject(new Error('Turnstile missing'));
    script.onerror = () => {
      // Allow a retry next time (e.g. after the internet connection comes back).
      scriptPromise = undefined;
      reject(new Error('Could not load the Turnstile script'));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

interface TurnstileProps {
  /** Called with a fresh token when the check passes, or null when it expires or fails. */
  onToken: (token: string | null) => void;
}

export function Turnstile({ onToken }: TurnstileProps) {
  // The empty box Cloudflare draws into.
  const containerRef = useRef<HTMLDivElement>(null);
  // Keep the latest onToken without re-drawing the box every time the form re-renders.
  const onTokenRef = useRef(onToken);
  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY;
    let widgetId: string | undefined;
    let cancelled = false;

    if (!siteKey) {
      // Without a site key we can't get a token; Supabase will refuse the request and the form
      // shows "security check failed". Logged as a developer warning (no personal data).
      console.warn('VITE_TURNSTILE_SITE_KEY is not set: the CAPTCHA cannot run.');
      return;
    }

    // Step 1: load the script, then Step 2: draw the box.
    loadTurnstile()
      .then((turnstile) => {
        if (cancelled || !containerRef.current) return;
        widgetId = turnstile.render(containerRef.current, {
          sitekey: siteKey,
          // Step 3: passed → give the token to the form.
          callback: (token) => onTokenRef.current(token),
          // Token too old, or the check failed → the form must wait for a new one.
          'expired-callback': () => onTokenRef.current(null),
          'error-callback': () => onTokenRef.current(null),
          language: 'auto',
        });
      })
      .catch(() => onTokenRef.current(null));

    // When the box is removed (or re-created), clean up Cloudflare's part too.
    return () => {
      cancelled = true;
      if (widgetId && window.turnstile) window.turnstile.remove(widgetId);
    };
  }, []);

  return <div ref={containerRef} className="captcha" data-testid="captcha" />;
}
