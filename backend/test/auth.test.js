import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import bcrypt from 'bcryptjs';
import app from '../src/app.js';
import Activity from '../src/models/Activity.js';
import Note from '../src/models/Note.js';
import User from '../src/models/User.js';
import { AUTH_COOKIE_NAME, createAuthToken } from '../src/utils/authToken.js';

process.env.JWT_SECRET = 'test-only-auth-secret-with-at-least-32-characters';

const userId = '64f123456789012345678901';
const otherUserId = '64f123456789012345678902';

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

function send(baseUrl, path, { method = 'GET', body, cookie } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (cookie) headers.Cookie = cookie;

  return fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

function cookiePair(response) {
  return response.headers.get('set-cookie').split(';')[0];
}

test('signup creates a session without exposing the password hash', async (t) => {
  const activityRecords = [];
  stub(t, Activity, 'create', async (input) => {
    activityRecords.push(input);
    return input;
  });
  const user = { _id: userId, email: 'person@example.com', passwordHash: 'never-return-this' };
  stub(t, User, 'create', async (input) => {
    assert.equal(input.email, 'person@example.com');
    assert.notEqual(input.passwordHash, 'password123');
    assert.equal(await bcrypt.compare('password123', input.passwordHash), true);
    return user;
  });
  stub(t, User, 'findById', () => ({
    select: async () => ({ _id: userId, email: user.email }),
  }));
  const baseUrl = await startServer(t);

  const invalid = await send(baseUrl, '/api/auth/signup', {
    method: 'POST',
    body: { email: 'bad-email', password: 'password123' },
  });
  assert.equal(invalid.status, 400);

  const oversizedPassword = await send(baseUrl, '/api/auth/signup', {
    method: 'POST',
    body: { email: 'person@example.com', password: 'x'.repeat(73) },
  });
  assert.equal(oversizedPassword.status, 400);

  const response = await send(baseUrl, '/api/auth/signup', {
    method: 'POST',
    body: { email: ' PERSON@example.com ', password: 'password123' },
  });
  assert.equal(response.status, 201);
  const payload = await response.json();
  assert.deepEqual(payload.user, { id: userId, email: 'person@example.com', name: '' });
  assert.equal(JSON.stringify(payload).includes('passwordHash'), false);
  assert.equal(activityRecords[0].userId, userId);
  assert.equal(activityRecords[0].type, 'auth.signup');
  assert.equal(activityRecords[0].description, 'Created an account');

  const cookie = response.headers.get('set-cookie');
  assert.match(cookie, new RegExp(`^${AUTH_COOKIE_NAME}=`));
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Lax/i);

  const currentUser = await send(baseUrl, '/api/auth/me', { cookie: cookiePair(response) });
  assert.equal(currentUser.status, 200);
  assert.deepEqual((await currentUser.json()).user, payload.user);
});

test('signup rejects duplicate email addresses', async (t) => {
  stub(t, User, 'create', async () => {
    const error = new Error('duplicate key');
    error.code = 11000;
    throw error;
  });
  const baseUrl = await startServer(t);

  const response = await send(baseUrl, '/api/auth/signup', {
    method: 'POST',
    body: { email: 'person@example.com', password: 'password123' },
  });
  assert.equal(response.status, 409);
  const payload = await response.json();
  assert.equal(payload.error.code, 'DUPLICATE_RECORD');
  assert.equal(payload.error.message, 'An account with this email already exists');
  assert.equal(payload.error.requestId, response.headers.get('x-request-id'));
});

test('login rejects invalid credentials and issues a cookie for valid credentials', async (t) => {
  const activityRecords = [];
  stub(t, Activity, 'create', async (input) => {
    activityRecords.push(input);
    return input;
  });
  const passwordHash = await bcrypt.hash('password123', 4);
  const user = { _id: userId, email: 'person@example.com', passwordHash };
  stub(t, User, 'findOne', (filter) => ({
    select: async (projection) => {
      assert.equal(projection, '+passwordHash');
      return filter.email === user.email ? user : null;
    },
  }));
  const baseUrl = await startServer(t);

  const invalid = await send(baseUrl, '/api/auth/login', {
    method: 'POST',
    body: { email: user.email, password: 'incorrect' },
  });
  assert.equal(invalid.status, 401);
  assert.equal(invalid.headers.get('set-cookie'), null);

  const response = await send(baseUrl, '/api/auth/login', {
    method: 'POST',
    body: { email: user.email, password: 'password123' },
  });
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).user, { id: userId, email: user.email, name: '' });
  assert.match(response.headers.get('set-cookie'), /HttpOnly/i);
  assert.equal(activityRecords.length, 1);
  assert.equal(activityRecords[0].type, 'auth.login');
  assert.equal(JSON.stringify(activityRecords).includes('password123'), false);
});

test('notes require a session and all note queries are scoped to the current user', async (t) => {
  let createdInput;
  stub(t, Activity, 'create', async (input) => input);
  const updateFilters = [];
  const deleteFilters = [];
  stub(t, User, 'findById', (id) => ({
    select: async () => [userId, otherUserId].includes(id)
      ? { _id: id, email: 'person@example.com' }
      : null,
  }));
  stub(t, Note, 'find', (filter) => ({
    select() { return this; },
    sort() { return this; },
    lean: async () => {
      assert.ok([userId, otherUserId].includes(filter.owner));
      return [];
    },
  }));
  stub(t, Note, 'create', async (input) => {
    createdInput = input;
    return { ...input, _id: '64f123456789012345678903', toObject() { return { ...this }; } };
  });
  stub(t, Note, 'findOneAndUpdate', async (filter) => {
    updateFilters.push(filter);
    return null;
  });
  stub(t, Note, 'findOne', (filter) => ({
    select: async () => [userId, otherUserId].includes(filter.owner)
      ? { title: 'Existing', content: '', contentFormat: 'plain', tags: [], isPinned: false }
      : null,
  }));
  stub(t, Note, 'findOneAndDelete', async (filter) => {
    deleteFilters.push(filter);
    return null;
  });
  const baseUrl = await startServer(t);
  const unauthenticated = await send(baseUrl, '/api/notes');
  assert.equal(unauthenticated.status, 401);

  const invalidSession = await send(baseUrl, '/api/notes', {
    cookie: `${AUTH_COOKIE_NAME}=not-a-valid-token`,
  });
  assert.equal(invalidSession.status, 401);

  const cookie = `${AUTH_COOKIE_NAME}=${createAuthToken(userId)}`;
  const list = await send(baseUrl, '/api/notes', { cookie });
  assert.equal(list.status, 200);
  assert.deepEqual(await list.json(), { notes: [] });

  const create = await send(baseUrl, '/api/notes', {
    method: 'POST',
    cookie,
    body: { title: 'Private note', content: '', tags: [], isPinned: false },
  });
  assert.equal(create.status, 201);
  assert.equal(createdInput.owner, userId);
  assert.equal((await create.json()).note.owner, undefined);

  const update = await send(baseUrl, '/api/notes/64f123456789012345678903', {
    method: 'PATCH',
    cookie,
    body: { title: 'Updated' },
  });
  assert.equal(update.status, 404);
  assert.deepEqual(updateFilters[0], { _id: '64f123456789012345678903', owner: userId });

  const remove = await send(baseUrl, '/api/notes/64f123456789012345678903', {
    method: 'DELETE',
    cookie,
  });
  assert.equal(remove.status, 404);
  assert.deepEqual(deleteFilters[0], { _id: '64f123456789012345678903', owner: userId });

  const foreignCookie = `${AUTH_COOKIE_NAME}=${createAuthToken(otherUserId)}`;
  const foreignSession = await send(baseUrl, '/api/notes', {
    cookie: foreignCookie,
  });
  assert.equal(foreignSession.status, 200);
  assert.deepEqual(await foreignSession.json(), { notes: [] });

  const foreignUpdate = await send(baseUrl, '/api/notes/64f123456789012345678903', {
    method: 'PATCH',
    cookie: foreignCookie,
    body: { title: 'Not yours' },
  });
  assert.equal(foreignUpdate.status, 404);
  assert.deepEqual(updateFilters[1], { _id: '64f123456789012345678903', owner: otherUserId });

  const foreignDelete = await send(baseUrl, '/api/notes/64f123456789012345678903', {
    method: 'DELETE',
    cookie: foreignCookie,
  });
  assert.equal(foreignDelete.status, 404);
  assert.deepEqual(deleteFilters[1], { _id: '64f123456789012345678903', owner: otherUserId });
});

test('logout clears the authentication cookie', async (t) => {
  const baseUrl = await startServer(t);
  const response = await send(baseUrl, '/api/auth/logout', { method: 'POST' });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('set-cookie'), /HttpOnly/i);
  assert.match(response.headers.get('set-cookie'), /Expires=Thu, 01 Jan 1970/i);
});

test('authenticated logout records activity while clearing the session', async (t) => {
  const activityRecords = [];
  stub(t, Activity, 'create', async (input) => {
    activityRecords.push(input);
    return input;
  });
  stub(t, User, 'findById', (id) => ({
    select: async () => (id === userId ? { _id: userId, email: 'person@example.com' } : null),
  }));
  const baseUrl = await startServer(t);
  const cookie = `${AUTH_COOKIE_NAME}=${createAuthToken(userId)}`;

  const response = await send(baseUrl, '/api/auth/logout', { method: 'POST', cookie });

  assert.equal(response.status, 200);
  assert.equal(activityRecords.length, 1);
  assert.equal(activityRecords[0].userId, userId);
  assert.equal(activityRecords[0].type, 'auth.logout');
});
