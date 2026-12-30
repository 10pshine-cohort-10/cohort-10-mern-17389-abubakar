import assert from 'node:assert/strict';
import { once } from 'node:events';
import { Writable } from 'node:stream';
import test from 'node:test';
import { createApp } from '../src/app.js';
import Activity from '../src/models/Activity.js';
import User from '../src/models/User.js';
import { AUTH_COOKIE_NAME, createAuthToken } from '../src/utils/authToken.js';
import { createLogger } from '../src/utils/logger.js';

process.env.JWT_SECRET = 'test-only-auth-secret-with-at-least-32-characters';

const userId = '64f123456789012345678901';

function stub(t, model, method, implementation) {
  const original = model[method];
  model[method] = implementation;
  t.after(() => {
    model[method] = original;
  });
}

async function startServer(t, serverApp) {
  const server = serverApp.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
}

function flush(logger) {
  return new Promise((resolve) => logger.flush(resolve));
}

test('HTTP logs include request IDs and status without query secrets, cookies, or note content', async (t) => {
  const lines = [];
  const destination = new Writable({
    write(chunk, _encoding, callback) {
      lines.push(chunk.toString());
      callback();
    },
  });
  const logger = createLogger({ level: 'debug', destination });
  const app = createApp({ loggerInstance: logger });
  stub(t, User, 'findById', () => ({
    select: async () => ({ _id: userId, email: 'person@example.com' }),
  }));
  stub(t, Activity, 'countDocuments', async () => {
    throw new Error('Private note content must not appear in logs');
  });
  stub(t, Activity, 'find', () => ({
    select() { return this; },
    sort() { return this; },
    skip() { return this; },
    limit() { return this; },
    lean: async () => [],
  }));
  const baseUrl = await startServer(t, app);

  const health = await fetch(`${baseUrl}/api/health?token=query-secret`, {
    headers: { Cookie: `${AUTH_COOKIE_NAME}=cookie-secret` },
  });
  assert.equal(health.status, 200);
  const requestId = health.headers.get('x-request-id');
  assert.ok(requestId);

  const failed = await fetch(`${baseUrl}/api/activity`, {
    headers: { Cookie: `${AUTH_COOKIE_NAME}=${createAuthToken(userId)}` },
  });
  assert.equal(failed.status, 500);
  const errorPayload = await failed.json();
  assert.equal(errorPayload.error.code, 'INTERNAL_SERVER_ERROR');
  assert.equal(errorPayload.error.message, 'An unexpected server error occurred');
  assert.equal(errorPayload.error.requestId, failed.headers.get('x-request-id'));
  await flush(logger);

  const serializedLogs = lines.join('');
  assert.doesNotMatch(serializedLogs, /query-secret|cookie-secret|Private note content/);

  const records = lines.map((line) => JSON.parse(line));
  const healthRecord = records.find((record) => record.msg === 'HTTP request completed' && record.route === '/api/health');
  assert.equal(healthRecord.requestId, requestId);
  assert.equal(healthRecord.method, 'GET');
  assert.equal(healthRecord.statusCode, 200);
  assert.equal(typeof healthRecord.time, 'number');

  const errorRecord = records.find((record) => record.msg === 'Application request failed');
  assert.equal(errorRecord.errorName, 'Error');
  assert.equal(errorRecord.statusCode, 500);
  const responseRecord = records.find((record) => record.msg === 'HTTP request completed' && record.statusCode === 500);
  assert.ok(responseRecord.requestId);
  assert.equal(responseRecord.route, '/api/activity');
});

test('Pino redacts sensitive fields if they are accidentally included in structured data', async (t) => {
  const lines = [];
  const destination = new Writable({
    write(chunk, _encoding, callback) {
      lines.push(chunk.toString());
      callback();
    },
  });
  const logger = createLogger({ level: 'info', destination });

  logger.info({
    password: 'password-secret',
    token: 'jwt-secret',
    cookie: 'cookie-secret',
    content: 'private-note-content',
    noteContent: 'private-note-content-again',
    credentials: { password: 'nested-password-secret' },
    session: { accessToken: 'nested-token-secret' },
    note: { title: 'private-note-title', content: 'nested-private-content', tags: ['private-tag'] },
  }, 'Sensitive field redaction check');
  await flush(logger);

  const output = lines.join('');
  assert.doesNotMatch(
    output,
    /password-secret|jwt-secret|cookie-secret|private-note-content|nested-password-secret|nested-token-secret|private-note-title|nested-private-content|private-tag/,
  );
  assert.equal((output.match(/\[REDACTED\]/g) || []).length, 10);
});
