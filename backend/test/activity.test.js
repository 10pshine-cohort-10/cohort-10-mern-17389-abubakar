import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import app from '../src/app.js';
import Activity from '../src/models/Activity.js';
import Note from '../src/models/Note.js';
import User from '../src/models/User.js';
import { AUTH_COOKIE_NAME, createAuthToken } from '../src/utils/authToken.js';

process.env.JWT_SECRET = 'test-only-auth-secret-with-at-least-32-characters';

const userId = '64f123456789012345678901';
const otherUserId = '64f123456789012345678902';
const noteId = '64f123456789012345678903';

function stub(t, model, method, implementation) {
  const original = model[method];
  model[method] = implementation;
  t.after(() => {
    model[method] = original;
  });
}

async function startServer(t, serverApp = app) {
  const server = serverApp.listen(0, '127.0.0.1');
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

function sessionCookie(id = userId) {
  return `${AUTH_COOKIE_NAME}=${createAuthToken(id)}`;
}

test('activity history requires authentication and scopes category pagination to the session user', async (t) => {
  const queryFilters = [];
  const queryOptions = [];
  stub(t, User, 'findById', (id) => ({
    select: async () => [userId, otherUserId].includes(id)
      ? { _id: id, email: 'person@example.com' }
      : null,
  }));
  stub(t, Activity, 'countDocuments', async (filter) => {
    queryFilters.push(filter);
    return 21;
  });
  stub(t, Activity, 'find', (filter) => {
    queryFilters.push(filter);
    const options = {};
    queryOptions.push(options);
    return {
      select(projection) { options.projection = projection; return this; },
      sort(sort) { options.sort = sort; return this; },
      skip(skip) { options.skip = skip; return this; },
      limit(limit) { options.limit = limit; return this; },
      lean: async () => [{
        _id: noteId,
        type: 'note.created',
        description: 'Created a note',
        resourceId: noteId,
        createdAt: new Date('2026-12-01T10:00:00.000Z'),
      }],
    };
  });

  const baseUrl = await startServer(t);
  const anonymous = await send(baseUrl, '/api/activity');
  assert.equal(anonymous.status, 401);

  const response = await send(baseUrl, '/api/activity?page=2&limit=10&category=notes', {
    cookie: sessionCookie(),
  });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.activities.length, 1);
  assert.equal(payload.activities[0].userId, undefined);
  assert.deepEqual(payload.pagination, {
    page: 2,
    limit: 10,
    total: 21,
    totalPages: 3,
    hasMore: true,
  });
  assert.deepEqual(queryFilters[0], {
    userId,
    type: { $in: ['note.created', 'note.updated', 'note.deleted', 'note.pinned', 'note.unpinned', 'note.tagged'] },
  });
  assert.deepEqual(queryOptions[0], {
    projection: '-userId -__v',
    sort: { createdAt: -1, _id: -1 },
    skip: 10,
    limit: 10,
  });

  const otherUserResponse = await send(baseUrl, '/api/activity?category=auth', {
    cookie: sessionCookie(otherUserId),
  });
  assert.equal(otherUserResponse.status, 200);
  assert.equal(queryFilters[2].userId, otherUserId);
  assert.deepEqual(queryFilters[2].type, { $in: ['auth.signup', 'auth.login', 'auth.logout'] });
});

test('activity history rejects malformed, excessive, and unsupported filters', async (t) => {
  stub(t, User, 'findById', () => ({
    select: async () => ({ _id: userId, email: 'person@example.com' }),
  }));
  stub(t, Activity, 'countDocuments', async () => {
    throw new Error('Invalid query should not access activity records');
  });
  const baseUrl = await startServer(t);

  for (const query of [
    '?page=0',
    '?page=10001',
    '?limit=51',
    '?limit=1&limit=2',
    '?category=private',
    '?userId=64f123456789012345678902',
  ]) {
    const response = await send(baseUrl, `/api/activity${query}`, { cookie: sessionCookie() });
    assert.equal(response.status, 400, query);
  }
});

test('note mutations write content-free activity records for create, update, tags, pin, and delete', async (t) => {
  const records = [];
  let note;
  stub(t, User, 'findById', () => ({
    select: async () => ({ _id: userId, email: 'person@example.com' }),
  }));
  stub(t, Activity, 'create', async (input) => {
    records.push(input);
    return input;
  });
  stub(t, Note, 'create', async (input) => {
    note = {
      ...input,
      _id: noteId,
      toObject() { return { ...this }; },
    };
    return note;
  });
  stub(t, Note, 'findOne', (filter) => ({
    select: async () => filter.owner === userId && note
      ? { ...note }
      : null,
  }));
  stub(t, Note, 'findOneAndUpdate', async (_filter, input) => {
    note = { ...note, ...input };
    return { ...note, toObject() { return { ...this }; } };
  });
  stub(t, Note, 'findOneAndDelete', async () => {
    const deleted = note;
    note = null;
    return deleted;
  });
  const baseUrl = await startServer(t);
  const cookie = sessionCookie();

  const created = await send(baseUrl, '/api/notes', {
    method: 'POST',
    cookie,
    body: {
      title: 'Private title must not be recorded',
      content: 'Private body must not be recorded',
      tags: ['private-tag'],
      isPinned: true,
    },
  });
  assert.equal(created.status, 201);
  assert.deepEqual(records.map((record) => record.type), ['note.created', 'note.tagged', 'note.pinned']);
  assert.equal(records.every((record) => record.userId === userId && record.resourceId === noteId), true);

  const updated = await send(baseUrl, `/api/notes/${noteId}`, {
    method: 'PATCH',
    cookie,
    body: {
      title: 'Another private title',
      content: 'Another private body',
      tags: ['changed'],
      isPinned: false,
    },
  });
  assert.equal(updated.status, 200);
  assert.deepEqual(records.slice(3).map((record) => record.type), [
    'note.updated',
    'note.tagged',
    'note.unpinned',
  ]);

  const unchanged = await send(baseUrl, `/api/notes/${noteId}`, {
    method: 'PATCH',
    cookie,
    body: { title: note.title, tags: note.tags, isPinned: note.isPinned },
  });
  assert.equal(unchanged.status, 200);
  assert.equal(records.length, 6);

  const deleted = await send(baseUrl, `/api/notes/${noteId}`, { method: 'DELETE', cookie });
  assert.equal(deleted.status, 200);
  assert.equal(records[6].type, 'note.deleted');
  assert.equal(records[6].resourceId, noteId);
  assert.doesNotMatch(JSON.stringify(records), /Private title|Private body|private-tag|Another private/i);
});
