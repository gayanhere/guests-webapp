// mailpit.ts: read the FAKE inbox (Mailpit) that the local Supabase sends its emails to.
//
// Locally and in CI, no real email is ever sent: every email Supabase "sends" lands in
// Mailpit, a small fake mail server running in Docker (open http://127.0.0.1:54324 to look).
// Tests use this helper to wait for an email and pull the link out of it, like a user would.
//
// Mailpit's API (https://mailpit.axllent.org/docs/api-v1/):
//   GET /api/v1/search?query=to:"a@b.test"  → list of matching emails (newest first)
//   GET /api/v1/message/<ID>                → one email, including its HTML

import { expect, type APIRequestContext } from '@playwright/test';

// The names a computer can use for itself. Mailpit must be on THIS computer (safety rule:
// tests never read a real mailbox).
const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '[::1]']);

/** One email, as far as tests care. */
export interface Email {
  subject: string;
  html: string;
}

export class Mailpit {
  private readonly url: string;

  constructor(private readonly request: APIRequestContext) {
    // Step 1: find Mailpit's address (written to .env.test by `npm run db:env`).
    const url = process.env.MAILPIT_URL;
    if (!url) {
      throw new Error('MAILPIT_URL is not set. Run: npm run db:start');
    }
    // Step 2: refuse anything that isn't on this computer.
    if (!LOCAL_HOSTNAMES.has(new URL(url).hostname)) {
      throw new Error(`[safety guard] MAILPIT_URL must be on this computer, not "${url}".`);
    }
    this.url = url;
  }

  /**
   * Wait (up to 15 seconds) until `count` emails have arrived for this address, then return
   * the NEWEST one. Use count = 2 to wait for the second email (e.g. a second reset link).
   */
  async waitForEmail(to: string, count = 1): Promise<Email> {
    let newestId = '';

    // Step 1: ask Mailpit again and again until enough emails are there. expect.poll
    // retries automatically (no fixed waits), like an explicit wait in Selenium.
    await expect
      .poll(
        async () => {
          const response = await this.request.get(`${this.url}/api/v1/search`, {
            params: { query: `to:"${to}"` },
          });
          const body = (await response.json()) as { messages: { ID: string }[] };
          newestId = body.messages[0]?.ID ?? '';
          return body.messages.length;
        },
        { message: `waiting for email number ${count} to arrive`, timeout: 15_000 },
      )
      .toBeGreaterThanOrEqual(count);

    // Step 2: read the newest email in full.
    const response = await this.request.get(`${this.url}/api/v1/message/${newestId}`);
    const message = (await response.json()) as { Subject: string; HTML: string };
    return { subject: message.Subject, html: message.HTML };
  }

  /** How many emails this address has received so far (no waiting). */
  async countEmails(to: string): Promise<number> {
    const response = await this.request.get(`${this.url}/api/v1/search`, {
      params: { query: `to:"${to}"` },
    });
    const body = (await response.json()) as { messages: unknown[] };
    return body.messages.length;
  }
}

/**
 * Pull our "/auth/confirm?..." link out of an email's HTML.
 * In: the email. Out: the full link, e.g. http://localhost:4173/auth/confirm?token_hash=...&type=email
 */
export function extractConfirmLink(email: Email): string {
  // Step 1: find href="...auth/confirm..." in the HTML.
  const match = /href="([^"]*\/auth\/confirm\?[^"]*)"/.exec(email.html);
  if (!match?.[1]) {
    throw new Error(`No /auth/confirm link found in the email "${email.subject}".`);
  }
  // Step 2: in HTML, "&" is written as "&amp;". Turn it back into "&" so the link works.
  return match[1].replaceAll('&amp;', '&');
}
