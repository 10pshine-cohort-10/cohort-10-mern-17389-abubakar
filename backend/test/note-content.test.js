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
const noteId = '64f123456789012345678903';

function stub(t, model, method, implementation) {
  const original = model[method];
  model[method] = implementation;
  t.after(() => {
    model[method] = original;
  });
}

function makeNote(input) {
  return {
    ...input,
    _id: noteId,
    toObject() {
      return { ...this };
    },
  };
}

function send(baseUrl, path, body, method = 'POST', cookie) {
  return fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
    },
    body: JSON.stringify(body),
  });
}

test('rich-text create and update store sanitized HTML while legacy content remains plain text', async (t) => {
  const createdInputs = [];
  const updatedInputs = [];
  stub(t, Activity, 'create', async (input) => input);
  stub(t, User, 'findById', (id) => ({
    select: async () => (id === userId ? { _id: id, email: 'person@example.com' } : null),
  }));
  stub(t, Note, 'create', async (input) => {
    createdInputs.push(input);
    return makeNote(input);
  });
  stub(t, Note, 'findOneAndUpdate', async (filter, input) => {
    assert.deepEqual(filter, { _id: noteId, owner: userId });
    updatedInputs.push(input);
    return makeNote(input);
  });
  stub(t, Note, 'findOne', () => ({
    select: async () => ({
      title: 'Formatted note',
      content: '',
      contentFormat: 'plain',
      tags: [],
      isPinned: false,
    }),
  }));

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const cookie = `${AUTH_COOKIE_NAME}=${createAuthToken(userId)}`;
  const unsafeHtml = [
    '<h2 style="text-align: center">A heading</h2>',
    '<p><strong>Bold</strong> <em>Italic</em> <u>Underlined</u>',
    '<a href="https://example.com" onclick="alert(1)">link</a>',
    '<a href="javascript:alert(1)">unsafe</a>',
    '<script>alert(1)</script><img src=x onerror="alert(1)"></p>',
    '<ul><li><p>Bullet</p></li></ul>',
    '<ol><li><p>Numbered</p></li></ol>',
  ].join('');

  const created = await send(baseUrl, '/api/notes', {
    title: 'Formatted note',
    content: unsafeHtml,
    contentFormat: 'html',
  }, 'POST', cookie);
  assert.equal(created.status, 201);
  const createdNote = (await created.json()).note;
  assert.equal(createdNote.contentFormat, 'html');
  assert.equal(createdNote.content, createdInputs[0].content);
  assert.match(createdNote.content, /<h2 style="text-align:center">A heading<\/h2>/);
  assert.match(createdNote.content, /<strong>Bold<\/strong>/);
  assert.match(createdNote.content, /<em>Italic<\/em>/);
  assert.match(createdNote.content, /<u>Underlined<\/u>/);
  assert.match(createdNote.content, /<ul><li><p>Bullet<\/p><\/li><\/ul>/);
  assert.match(createdNote.content, /<ol><li><p>Numbered<\/p><\/li><\/ol>/);
  assert.match(createdNote.content, /href="https:\/\/example\.com"/);
  assert.doesNotMatch(createdNote.content, /<script|<img|onclick|onerror|javascript:/i);

  const updated = await send(baseUrl, `/api/notes/${noteId}`, {
    content: '<p><strong>Updated safely</strong></p><script>bad()</script>',
    contentFormat: 'html',
  }, 'PATCH', cookie);
  assert.equal(updated.status, 200);
  assert.equal(updatedInputs[0].content, '<p><strong>Updated safely</strong></p>');
  assert.equal((await updated.json()).note.content, updatedInputs[0].content);

  const invalidFormat = await send(baseUrl, '/api/notes', {
    title: 'Invalid format',
    content: '<p>text</p>',
    contentFormat: 'markdown',
  }, 'POST', cookie);
  assert.equal(invalidFormat.status, 400);

  const nullFormat = await send(baseUrl, '/api/notes', {
    title: 'Null format',
    content: '<p>text</p>',
    contentFormat: null,
  }, 'POST', cookie);
  assert.equal(nullFormat.status, 400);

  const oversized = await send(baseUrl, '/api/notes', {
    title: 'Too long',
    content: 'x'.repeat(100001),
    contentFormat: 'html',
  }, 'POST', cookie);
  assert.equal(oversized.status, 400);

  const legacy = await send(baseUrl, '/api/notes', {
    title: 'Legacy note',
    content: '<strong>Displayed as plain text</strong>',
  }, 'POST', cookie);
  assert.equal(legacy.status, 201);
  assert.equal(createdInputs[1].contentFormat, 'plain');
  assert.equal((await legacy.json()).note.content, '<strong>Displayed as plain text</strong>');
});
