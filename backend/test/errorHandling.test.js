import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import mongoose from 'mongoose';
import app from '../src/app.js';
import Activity from '../src/models/Activity.js';
import Note from '../src/models/Note.js';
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

async function startServer(t) {
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
}

function sessionCookie() {
  return `${AUTH_COOKIE_NAME}=${createAuthToken(userId)}`;
}

function assertErrorEnvelope(payload, { code, requestId }) {
  assert.deepEqual(Object.keys(payload), ['error']);
  assert.equal(payload.error.code, code);
  assert.equal(typeof payload.error.message, 'string');
  assert.equal(payload.error.requestId, requestId);
}

test('unknown routes, malformed JSON, and unauthenticated requests use the same error envelope', async (t) => {
  const baseUrl = await startServer(t);
  const cases = [
    { path: '/api/not-a-route', status: 404, code: 'NOT_FOUND' },
    { path: '/api/notes', status: 401, code: 'AUTHENTICATION_REQUIRED' },
  ];

  for (const item of cases) {
    const response = await fetch(`${baseUrl}${item.path}`);
    assert.equal(response.status, item.status);
    assertErrorEnvelope(await response.json(), {
      code: item.code,
      requestId: response.headers.get('x-request-id'),
    });
  }

  const malformed = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"email":',
  });
  assert.equal(malformed.status, 400);
  const malformedPayload = await malformed.json();
  assertErrorEnvelope(malformedPayload, {
    code: 'INVALID_JSON',
    requestId: malformed.headers.get('x-request-id'),
  });
});

test('oversized JSON requests return a safe payload error', async (t) => {
  const baseUrl = await startServer(t);
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ value: 'x'.repeat(129 * 1024) }),
  });

  assert.equal(response.status, 413);
  assertErrorEnvelope(await response.json(), {
    code: 'PAYLOAD_TOO_LARGE',
    requestId: response.headers.get('x-request-id'),
  });
});

test('Mongoose validation errors return a sanitized 422 response', async (t) => {
  stub(t, User, 'findById', () => ({
    select: async () => ({ _id: userId, email: 'person@example.com' }),
  }));
  const validationError = new mongoose.Error.ValidationError();
  validationError.addError('title', new mongoose.Error.ValidatorError({
    path: 'title',
    value: 'private-title-value',
    message: 'validation details must not be exposed',
  }));
  stub(t, Note, 'create', async () => {
    throw validationError;
  });
  const baseUrl = await startServer(t);

  const response = await fetch(`${baseUrl}/api/notes`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: sessionCookie(),
    },
    body: JSON.stringify({ title: 'A valid title', content: '', tags: [] }),
  });

  assert.equal(response.status, 422);
  const payload = await response.json();
  assertErrorEnvelope(payload, {
    code: 'VALIDATION_ERROR',
    requestId: response.headers.get('x-request-id'),
  });
  assert.doesNotMatch(JSON.stringify(payload), /private-title-value|validation details/);
});

test('duplicate-key and cast errors are normalized without returning database values', async (t) => {
  stub(t, User, 'findById', () => ({
    select: async () => ({ _id: userId, email: 'person@example.com' }),
  }));
  const duplicateError = new Error('duplicate key for private value');
  duplicateError.code = 11000;
  stub(t, Note, 'create', async () => {
    throw duplicateError;
  });
  const baseUrl = await startServer(t);

  const duplicateResponse = await fetch(`${baseUrl}/api/notes`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: sessionCookie(),
    },
    body: JSON.stringify({ title: 'A valid title', content: '', tags: [] }),
  });
  assert.equal(duplicateResponse.status, 409);
  const duplicatePayload = await duplicateResponse.json();
  assertErrorEnvelope(duplicatePayload, {
    code: 'DUPLICATE_RECORD',
    requestId: duplicateResponse.headers.get('x-request-id'),
  });
  assert.doesNotMatch(JSON.stringify(duplicatePayload), /private value/);

  const castError = new mongoose.Error.CastError('ObjectId', 'private-id', 'owner');
  stub(t, Note, 'create', async () => {
    throw castError;
  });
  const castResponse = await fetch(`${baseUrl}/api/notes`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: sessionCookie(),
    },
    body: JSON.stringify({ title: 'A valid title', content: '', tags: [] }),
  });
  assert.equal(castResponse.status, 400);
  const castPayload = await castResponse.json();
  assertErrorEnvelope(castPayload, {
    code: 'INVALID_RESOURCE_ID',
    requestId: castResponse.headers.get('x-request-id'),
  });
  assert.doesNotMatch(JSON.stringify(castPayload), /private-id|owner/);
});

test('invalid resource IDs are reported without exposing database cast details', async (t) => {
  stub(t, User, 'findById', () => ({
    select: async () => ({ _id: userId, email: 'person@example.com' }),
  }));
  const baseUrl = await startServer(t);
  const response = await fetch(`${baseUrl}/api/notes/not-an-id`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Cookie: sessionCookie(),
    },
    body: JSON.stringify({ title: 'Updated title' }),
  });

  assert.equal(response.status, 400);
  assertErrorEnvelope(await response.json(), {
    code: 'INVALID_RESOURCE_ID',
    requestId: response.headers.get('x-request-id'),
  });
});

test('database connection failures return 503 without leaking connection details', async (t) => {
  stub(t, User, 'findById', () => ({
    select: async () => ({ _id: userId, email: 'person@example.com' }),
  }));
  stub(t, Activity, 'countDocuments', async () => {
    const error = new Error('mongodb://private-user:private-password@private-host/notes');
    error.name = 'MongooseServerSelectionError';
    throw error;
  });
  stub(t, Activity, 'find', () => ({
    select() { return this; },
    sort() { return this; },
    skip() { return this; },
    limit() { return this; },
    lean: async () => [],
  }));
  const baseUrl = await startServer(t);

  const response = await fetch(`${baseUrl}/api/activity`, {
    headers: { Cookie: sessionCookie() },
  });

  assert.equal(response.status, 503);
  const payload = await response.json();
  assertErrorEnvelope(payload, {
    code: 'DATABASE_UNAVAILABLE',
    requestId: response.headers.get('x-request-id'),
  });
  assert.doesNotMatch(JSON.stringify(payload), /private-user|private-password|private-host/);
});

test('unexpected errors return generic messages and omit internal details', async (t) => {
  const appWithSilentLogs = (await import('../src/app.js')).createApp({
    loggerInstance: createLogger({ level: 'silent' }),
  });
  stub(t, Activity, 'countDocuments', async () => {
    throw new Error('private database implementation detail');
  });
  stub(t, Activity, 'find', () => ({
    select() { return this; },
    sort() { return this; },
    skip() { return this; },
    limit() { return this; },
    lean: async () => [],
  }));
  stub(t, User, 'findById', () => ({
    select: async () => ({ _id: userId, email: 'person@example.com' }),
  }));
  const server = appWithSilentLogs.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/activity`, {
    headers: { Cookie: sessionCookie() },
  });
  assert.equal(response.status, 500);
  const payload = await response.json();
  assertErrorEnvelope(payload, {
    code: 'INTERNAL_SERVER_ERROR',
    requestId: response.headers.get('x-request-id'),
  });
  assert.doesNotMatch(JSON.stringify(payload), /private database implementation detail/);
});
