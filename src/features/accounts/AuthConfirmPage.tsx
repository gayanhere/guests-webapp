// AuthConfirmPage.tsx: where links in our emails land ("/auth/confirm?token_hash=...&type=...").
//
// What it does:
//   1. Reads the one-time code (token_hash) and the kind of link (type) from the address.
//   2. Sends the code to Supabase to check it. A code works ONCE and expires after 1 hour.
//   3. type=email    (sign-up confirmation) → the user is now logged in → dashboard.
//      type=recovery (password reset)       → "choose a new password" page.
//   4. Wrong, used or expired code → "This link doesn't work", with ways to continue.

import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../lib/supabase';

// The only two kinds of link we send. Anything else in the address is treated as invalid.
const LINK_TYPES = ['email', 'recovery'] as const;
type LinkType = (typeof LINK_TYPES)[number];

function isLinkType(value: string | null): value is LinkType {
  return value !== null && (LINK_TYPES as readonly string[]).includes(value);
}

export function AuthConfirmPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // "failed" = Supabase said the code is wrong, used or expired.
  const [failed, setFailed] = useState(false);
  // Makes sure we check the code only once (React may run the effect twice in development,
  // and a second check of a one-time code would always fail).
  const alreadyChecked = useRef(false);

  // Step 1: read the code and the link type from the address.
  const tokenHash = searchParams.get('token_hash');
  const type = searchParams.get('type');
  // If either is missing or the type is not one we send, the link is broken: no need to ask
  // Supabase at all. (Worked out right here while drawing the page, not inside the effect.)
  const linkIsMalformed = !tokenHash || !isLinkType(type);

  useEffect(() => {
    // Nothing to check for a broken link, and never check the same one-time code twice.
    if (linkIsMalformed || alreadyChecked.current) return;
    alreadyChecked.current = true;

    // Step 2: ask Supabase to check the code.
    void supabase.auth.verifyOtp({ token_hash: tokenHash, type }).then(({ error }) => {
      if (error) {
        // Step 4: wrong, used or expired.
        setFailed(true);
        return;
      }
      // Step 3: go on. "replace" removes the code from the browser history.
      if (type === 'recovery') {
        // The "recovery" flag lets the reset page know we really came from a reset link.
        navigate('/reset-password', { replace: true, state: { recovery: true } });
      } else {
        navigate('/dashboard', { replace: true, state: { notice: 'emailConfirmed' } });
      }
    });
  }, [linkIsMalformed, tokenHash, type, navigate]);

  if (linkIsMalformed || failed) {
    return (
      <>
        <h1>{t('auth.confirm.invalidTitle')}</h1>
        <p data-testid="link-invalid">{t('auth.confirm.invalidBody')}</p>
        <p>
          <Link to="/forgot-password">{t('auth.confirm.requestNew')}</Link>
        </p>
        <p>
          <Link to="/login">{t('common.backToLogin')}</Link>
        </p>
      </>
    );
  }

  return <p role="status">{t('auth.confirm.checking')}</p>;
}
