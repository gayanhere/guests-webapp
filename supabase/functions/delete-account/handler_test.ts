// handler_test.ts: unit tests (Deno test) for the delete-account function's decisions (FR-04).
//
// The handler gets FAKE connections (like mocks in a Java unit test): a fake Auth server that
// knows one token, a fake "delete user" that records what it was asked to delete, a fake sleep
// that returns at once, and a log that collects lines so we can check what would be logged.
// Run: npm run test:functions

import assert from 'node:assert/strict';
import { bearerToken, createHandler, type DeleteAccountDeps, RETRY_DELAYS_MS } from './handler.ts';

// Made-up test values (not real tokens or ids).
const TOKEN_A = 'fake-token-of-user-a';
const USER_A = '00000000-0000-4000-8000-00000000000a';
const USER_B = '00000000-0000-4000-8000-00000000000b';
const APP = 'http://localhost:4173';

/**
 * Builds fake connections plus a record of what happened.
 * In: how many delete attempts should fail first, and whether the Auth server is "down".
 */
function fakes({ failFirstDeletes = 0, authDown = false } = {}) {
  const record = {
    deleted: [] as string[],
    deleteCalls: 0,
    sleeps: [] as number[],
    logs: [] as string[],
  };
  const deps: DeleteAccountDeps = {
    findUserId(token) {
      if (authDown) return Promise.reject(new Error('down'));
      // The fake Auth server knows exactly one token: user A's.
      return Promise.resolve(token === TOKEN_A ? USER_A : null);
    },
    deleteUser(userId) {
      record.deleteCalls++;
      if (record.deleteCalls <= failFirstDeletes) return Promise.reject(new Error('fake failure'));
      record.deleted.push(userId);
      return Promise.resolve();
    },
    sleep(ms) {
      record.sleeps.push(ms);
      return Promise.resolve();
    },
    log(message) {
      record.logs.push(message);
    },
  };
  return { deps, record };
}

/** Builds a request like the app sends (POST, JSON body, login token, our address). */
function deleteRequest({
  body = JSON.stringify({ confirm: 'DELETE' }) as string | null,
  authorization = `Bearer ${TOKEN_A}` as string | null,
  method = 'POST',
  origin = APP,
} = {}): Request {
  const headers = new Headers({ 'Content-Type': 'application/json', Origin: origin });
  if (authorization !== null) headers.set('Authorization', authorization);
  return new Request('http://localhost/functions/v1/delete-account', {
    method,
    headers,
    body: method === 'POST' ? body : null,
  });
}

Deno.test(
  'FR-04-AC2 a logged-in user who confirms with DELETE is deleted (that user only)',
  async () => {
    // Arrange: working fake connections.
    const { deps, record } = fakes();

    // Act: user A asks to delete their account.
    const response = await createHandler(deps)(deleteRequest());

    // Assert: success, and exactly user A was deleted, once.
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { deleted: true });
    assert.deepEqual(record.deleted, [USER_A]);
    // The browser may read the answer (our own address is echoed back).
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), APP);
  },
);

Deno.test(
  'FR-04-AC2 @security naming another user in the body is refused and deletes nobody',
  async () => {
    // Arrange: user A's token, but the body also names user B.
    const { deps, record } = fakes();
    const body = JSON.stringify({ confirm: 'DELETE', userId: USER_B });

    // Act
    const response = await createHandler(deps)(deleteRequest({ body }));

    // Assert: refused (extra fields are never accepted), nothing deleted.
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: 'confirmation_required' });
    assert.deepEqual(record.deleted, []);
  },
);

Deno.test('FR-04-AC1 without exactly DELETE, nothing is deleted', async () => {
  // Arrange: wrong words, wrong case, wrong shape, and not JSON at all.
  const bodies = [
    JSON.stringify({ confirm: 'delete' }),
    JSON.stringify({ confirm: 'DELETE ' }),
    JSON.stringify({ confirm: 'මකන්න' }),
    JSON.stringify({}),
    JSON.stringify('DELETE'),
    'not json',
    '',
  ];
  for (const body of bodies) {
    const { deps, record } = fakes();

    // Act
    const response = await createHandler(deps)(deleteRequest({ body }));

    // Assert: refused with "confirmation_required", nobody deleted.
    assert.equal(response.status, 400, body);
    assert.deepEqual(await response.json(), { error: 'confirmation_required' });
    assert.deepEqual(record.deleted, [], body);
  }
});

Deno.test('FR-04-AC2 @security without a valid login token, nothing is deleted', async () => {
  // Arrange: no header, wrong scheme, an empty token, and a token the Auth server doesn't know
  // (expired, made up, or its user is already gone).
  const headers = [null, `Basic ${TOKEN_A}`, 'Bearer', 'Bearer ', 'Bearer made-up-token'];
  for (const authorization of headers) {
    const { deps, record } = fakes();

    // Act
    const response = await createHandler(deps)(deleteRequest({ authorization }));

    // Assert: 401 "not logged in", nobody deleted.
    assert.equal(response.status, 401, String(authorization));
    assert.deepEqual(await response.json(), { error: 'not_logged_in' });
    assert.deepEqual(record.deleted, [], String(authorization));
  }
});

Deno.test('FR-04-AC5 a failed delete is tried again (3 attempts) and then succeeds', async () => {
  // Arrange: the first two attempts fail.
  const { deps, record } = fakes({ failFirstDeletes: 2 });

  // Act
  const response = await createHandler(deps)(deleteRequest());

  // Assert: success on the 3rd attempt, after waiting the planned times in between.
  assert.equal(response.status, 200);
  assert.equal(record.deleteCalls, 3);
  assert.deepEqual(record.sleeps, RETRY_DELAYS_MS);
  assert.deepEqual(record.deleted, [USER_A]);
});

Deno.test('FR-04-AC5 if all 3 attempts fail, the app is told to try again', async () => {
  // Arrange: every attempt fails.
  const { deps, record } = fakes({ failFirstDeletes: 99 });

  // Act
  const response = await createHandler(deps)(deleteRequest());

  // Assert: 500 "delete_failed" after exactly 3 attempts (nothing half-deleted: the real delete
  // is all or nothing).
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), { error: 'delete_failed' });
  assert.equal(record.deleteCalls, 3);
  assert.deepEqual(record.deleted, []);
});

Deno.test(
  'FR-04-AC5 if the Auth server is unreachable, nothing is deleted and the app is told to try again',
  async () => {
    // Arrange
    const { deps, record } = fakes({ authDown: true });

    // Act
    const response = await createHandler(deps)(deleteRequest());

    // Assert
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), { error: 'delete_failed' });
    assert.equal(record.deleteCalls, 0);
  },
);

Deno.test('NFR-04 @security the log never contains the login token', async () => {
  // Arrange: a run with retries and a failure, so several log lines are written.
  const success = fakes({ failFirstDeletes: 1 });
  const failure = fakes({ failFirstDeletes: 99 });

  // Act
  await createHandler(success.deps)(deleteRequest());
  await createHandler(failure.deps)(deleteRequest());

  // Assert: lines were written, and none contains the token.
  const logs = [...success.record.logs, ...failure.record.logs];
  assert.ok(logs.length >= 2);
  for (const line of logs) assert.equal(line.includes(TOKEN_A), false, line);
});

Deno.test(
  'FR-04-AC2 only POST deletes; the browser pre-check (OPTIONS) gets an empty yes',
  async () => {
    // Arrange
    const { deps, record } = fakes();
    const handler = createHandler(deps);

    // Act
    const preCheck = await handler(deleteRequest({ method: 'OPTIONS' }));
    const get = await handler(deleteRequest({ method: 'GET' }));

    // Assert: OPTIONS → 204 with CORS headers; GET → 405; nobody deleted.
    assert.equal(preCheck.status, 204);
    assert.equal(preCheck.headers.get('Access-Control-Allow-Origin'), APP);
    assert.equal(get.status, 405);
    assert.deepEqual(record.deleted, []);
  },
);

Deno.test('FR-04-AC2 bearerToken reads only a well-formed "Bearer <token>" header', () => {
  assert.equal(bearerToken('Bearer abc.def'), 'abc.def');
  assert.equal(bearerToken('bearer abc'), 'abc');
  assert.equal(bearerToken('  Bearer   abc  '), 'abc');
  assert.equal(bearerToken(null), null);
  assert.equal(bearerToken('Bearer a b'), null);
  assert.equal(bearerToken('Token abc'), null);
});
