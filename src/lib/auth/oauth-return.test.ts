// oauth-return.test.ts: unit tests (Vitest) for readOAuthReturn: reading the address that
// Google's sign-in screen sends the browser back to (FR-01).

import { describe, expect, it } from 'vitest';
import { readOAuthReturn } from './oauth-return';

describe('readOAuthReturn', () => {
  it('FR-01-AC1 a one-time code means Google said yes', () => {
    // Arrange + Act: the address Supabase sends back after a good Google sign-in.
    const result = readOAuthReturn('?code=abc-123', '');
    // Assert: the code is handed over, exactly as it was.
    expect(result).toEqual({ kind: 'code', code: 'abc-123' });
  });

  it('FR-01-AC3 "access_denied" (the person pressed Cancel) is reported as cancelled', () => {
    const result = readOAuthReturn(
      '?error=access_denied&error_code=provider_error&error_description=Cancelled',
      '',
    );
    expect(result).toEqual({ kind: 'cancelled' });
  });

  it('FR-01-AC3 a cancel reported after "#" (older sign-in flow) is read too', () => {
    const result = readOAuthReturn('', '#error=access_denied&error_description=Cancelled');
    expect(result).toEqual({ kind: 'cancelled' });
  });

  it('FR-01-AC3 any other error is a general failure', () => {
    // Arrange: errors Google or Supabase can send, after "?" and after "#".
    const answers = [
      readOAuthReturn('?error=server_error&error_description=Something', ''),
      readOAuthReturn('?error=invalid_request', ''),
      readOAuthReturn('', '#error=temporarily_unavailable'),
    ];
    // Assert: every one is "failed".
    for (const answer of answers) expect(answer).toEqual({ kind: 'failed' });
  });

  it('FR-01-AC3 an error wins even if a code is also in the address', () => {
    // A link with both is not normal; we must not log anyone in from it.
    expect(readOAuthReturn('?code=abc&error=access_denied', '')).toEqual({ kind: 'cancelled' });
    expect(readOAuthReturn('?code=abc', '#error=server_error')).toEqual({ kind: 'failed' });
  });

  it('FR-01-AC3 an address with no code and no error is a failure, not an endless wait', () => {
    expect(readOAuthReturn('', '')).toEqual({ kind: 'failed' });
    expect(readOAuthReturn('?', '#')).toEqual({ kind: 'failed' });
    expect(readOAuthReturn('?code=', '')).toEqual({ kind: 'failed' });
    expect(readOAuthReturn('?code=%20%20', '')).toEqual({ kind: 'failed' });
    expect(readOAuthReturn('?something=else', '')).toEqual({ kind: 'failed' });
  });

  it('FR-01 a code after "#" is ignored (our secure sign-in flow always sends it after "?")', () => {
    expect(readOAuthReturn('', '#code=abc')).toEqual({ kind: 'failed' });
  });
});
