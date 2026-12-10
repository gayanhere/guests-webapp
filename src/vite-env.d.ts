// vite-env.d.ts: tells TypeScript which settings (environment variables) the app reads.
//
// Only variables starting with VITE_ are put into the app by Vite, which means they end up in the
// browser where anyone can read them. So ONLY public values belong here:
//   - the Supabase address and its PUBLISHABLE key (safe: it only allows what RLS allows)
//   - the Turnstile SITE key (safe: it's meant to be public)
// Secret keys must NEVER get a VITE_ name (security rule 3).

/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Address of the Supabase project, e.g. http://127.0.0.1:54321 locally. */
  readonly VITE_SUPABASE_URL?: string;
  /** Supabase publishable (anon) key: public by design. */
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  /** Cloudflare Turnstile site key (CAPTCHA): public by design. */
  readonly VITE_TURNSTILE_SITE_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
