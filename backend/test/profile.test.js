import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import bcrypt from 'bcryptjs';
import app from '../src/app.js';
import Activity from '../src/models/Activity.js';
import User from '../src/models/User.js';
import { AUTH_COOKIE_NAME, createAuthToken } from '../src/utils/authToken.js';

process.env.JWT_SECRET = 'test-only-auth-secret-with-at-least-32-characters';

const userId = '64f123456789012345678901';
const otherUserId = '64f123456789012345678902';
const createdAt = new Date('2025-03-10T12:00:00.000Z');
const updatedAt = new Date('2026-03-10T12:00:00.000Z');
const baseUser = {
  _id: userId,
  name: 'Memo User',
  email: 'person@example.com',
  createdAt,
  updatedAt,
};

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

function cookieFor(id = userId) {
  return `${AUTH_COOKIE_NAME}=${createAuthToken(id)}`;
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

function stubCurrentUser(t, { passwordHash } = {}) {
  stub(t, User, 'findById', (id) => ({
    select: async (projection) => (
      projection === '+passwordHash'
        ? { ...baseUser, _id: id, passwordHash }
        : { ...baseUser, _id: id }
    ),
  }));
}

test('profile endpoints require authentication and return only safe current-user fields', async (t) => {
  stubCurrentUser(t);
  const baseUrl = await startServer(t);

  const anonymous = await send(baseUrl, '/api/profile');
  assert.equal(anonymous.status, 401);
  assert.equal((await anonymous.json()).error.code, 'AUTHENTICATION_REQUIRED');

  const response = await send(baseUrl, '/api/profile', { cookie: cookieFor() });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.deepEqual(payload, {
    profile: {
      id: userId,
      name: baseUser.name,
      email: baseUser.email,
      createdAt: createdAt.toISOString(),
      updatedAt: updatedAt.toISOString(),
    },
  });
  assert.doesNotMatch(JSON.stringify(payload), /passwordHash|password|role|secret/);
});

test('profile updates are allowlisted, validated, and scoped to the authenticated user', async (t) => {
  stubCurrentUser(t);
  const updates = [];
  stub(t, User, 'findByIdAndUpdate', (id, update, options) => {
    updates.push({ id, update, options });
    return {
      select: async () => ({
        ...baseUser,
        ...update.$set,
      }),
    };
  });
  const baseUrl = await startServer(t);

  const response = await send(baseUrl, '/api/profile', {
    method: 'PATCH',
    cookie: cookieFor(),
    body: { name: '  Amina Example  ' },
  });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).profile.name, 'Amina Example');
  assert.deepEqual(updates[0], {
    id: userId,
    update: { $set: { name: 'Amina Example' } },
    options: { new: true, runValidators: true },
  });

  for (const body of [
    { name: '   ' },
    { name: 'x'.repeat(81) },
    { name: 'Name', email: 'changed@example.com' },
    { name: 'Name', role: 'admin' },
    { name: 'Name', _id: otherUserId },
  ]) {
    const invalid = await send(baseUrl, '/api/profile', {
      method: 'PATCH',
      cookie: cookieFor(),
      body,
    });
    assert.equal(invalid.status, 400);
    assert.equal((await invalid.json()).error.code, 'INVALID_INPUT');
  }
  assert.equal(updates.length, 1);

  const anotherUser = await send(baseUrl, '/api/profile', {
    method: 'PATCH',
    cookie: cookieFor(otherUserId),
    body: { name: 'Other account' },
  });
  assert.equal(anotherUser.status, 200);
  assert.equal(updates[1].id, otherUserId);
});

test('password changes verify the current password, enforce policy, and authenticate with the new password', async (t) => {
  const originalPasswordHash = await bcrypt.hash('CurrentPassword123', 4);
  let storedPasswordHash = originalPasswordHash;
  stubCurrentUser(t, { passwordHash: storedPasswordHash });
  const passwordUpdates = [];
  stub(t, User, 'findOneAndUpdate', async (filter, update) => {
    passwordUpdates.push({ filter, update });
    if (filter.passwordHash !== storedPasswordHash) return null;
    storedPasswordHash = update.$set.passwordHash;
    return { _id: userId };
  });
  stub(t, User, 'findOne', (filter) => ({
    select: async () => filter.email === baseUser.email
      ? { ...baseUser, passwordHash: storedPasswordHash }
      : null,
  }));
  stub(t, Activity, 'create', async (activity) => activity);
  const baseUrl = await startServer(t);

  const incorrectCurrent = await send(baseUrl, '/api/profile/password', {
    method: 'PATCH',
    cookie: cookieFor(),
    body: { currentPassword: 'WrongPassword123', newPassword: 'NewPassword123' },
  });
  assert.equal(incorrectCurrent.status, 400);
  assert.equal((await incorrectCurrent.json()).error.code, 'INVALID_CURRENT_PASSWORD');
  assert.equal(passwordUpdates.length, 0);

  const weakPassword = await send(baseUrl, '/api/profile/password', {
    method: 'PATCH',
    cookie: cookieFor(),
    body: { currentPassword: 'CurrentPassword123', newPassword: 'short' },
  });
  assert.equal(weakPassword.status, 400);
  assert.equal((await weakPassword.json()).error.code, 'INVALID_INPUT');
  assert.equal(passwordUpdates.length, 0);

  const changed = await send(baseUrl, '/api/profile/password', {
    method: 'PATCH',
    cookie: cookieFor(),
    body: { currentPassword: 'CurrentPassword123', newPassword: 'NewPassword456' },
  });
  assert.equal(changed.status, 200);
  assert.deepEqual(await changed.json(), { message: 'Password updated successfully' });
  assert.equal(await bcrypt.compare('NewPassword456', storedPasswordHash), true);
  assert.equal(await bcrypt.compare('CurrentPassword123', storedPasswordHash), false);
  assert.deepEqual(passwordUpdates[0].filter, {
    _id: userId,
    passwordHash: originalPasswordHash,
  });

  const oldLogin = await send(baseUrl, '/api/auth/login', {
    method: 'POST',
    body: { email: baseUser.email, password: 'CurrentPassword123' },
  });
  assert.equal(oldLogin.status, 401);

  const newLogin = await send(baseUrl, '/api/auth/login', {
    method: 'POST',
    body: { email: baseUser.email, password: 'NewPassword456' },
  });
  assert.equal(newLogin.status, 200);
  const loginPayload = await newLogin.json();
  assert.deepEqual(loginPayload.user, { id: userId, email: baseUser.email, name: baseUser.name });
  assert.doesNotMatch(JSON.stringify(loginPayload), /passwordHash|CurrentPassword123|NewPassword456/);
});
