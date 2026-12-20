import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiError, profileApi, request } from '../src/api.js';

function stubFetch(t, implementation) {
  const original = globalThis.fetch;
  globalThis.fetch = implementation;
  t.after(() => {
    globalThis.fetch = original;
  });
}

function jsonResponse(status, payload) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'X-Request-Id': 'request-123',
    },
  });
}

test('API errors preserve safe backend codes and request IDs', async (t) => {
  stubFetch(t, async () => jsonResponse(422, {
    error: {
      code: 'INVALID_INPUT',
      message: 'Enter a valid email address',
      requestId: 'server-request-456',
    },
  }));

  await assert.rejects(request('/auth/signup'), (error) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, 422);
    assert.equal(error.code, 'INVALID_INPUT');
    assert.equal(error.requestId, 'server-request-456');
    assert.equal(error.message, 'Enter a valid email address');
    return true;
  });
});

test('HTTP status errors use friendly messages and never show internal 5xx details', async (t) => {
  const cases = [
    [400, 'INVALID_INPUT', 'Enter a valid email address'],
    [401, 'INVALID_CREDENTIALS', 'Invalid email or password.'],
    [403, 'HTTP_403', 'You do not have permission to perform this action.'],
    [404, 'NOT_FOUND', 'Note not found'],
    [409, 'DUPLICATE_RECORD', 'An account with this email already exists'],
    [422, 'VALIDATION_ERROR', 'Please check the submitted data'],
    [429, 'HTTP_429', 'Too many requests. Please wait a moment and try again.'],
    [500, 'INTERNAL_SERVER_ERROR', 'Something went wrong on our end. Please try again.'],
    [503, 'DATABASE_UNAVAILABLE', 'The service is temporarily unavailable. Please try again shortly.'],
  ];

  for (const [status, code, message] of cases) {
    const backendMessage = {
      400: 'Enter a valid email address',
      401: 'Invalid email or password',
      404: 'Note not found',
      409: 'An account with this email already exists',
      422: 'Please check the submitted data',
    }[status] || 'private server failure details';
    stubFetch(t, async () => jsonResponse(status, {
      error: { code, message: backendMessage },
    }));
    await assert.rejects(request('/auth/login'), (error) => {
      assert.equal(error.status, status);
      assert.equal(error.message, message);
      if (status >= 500) assert.doesNotMatch(error.message, /private server failure/);
      return true;
    });
  }
});

test('network and invalid response failures produce typed API errors', async (t) => {
  stubFetch(t, async () => {
    throw new TypeError('network connection refused');
  });
  await assert.rejects(request('/notes'), (error) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.code, 'NETWORK_ERROR');
    assert.match(error.message, /Check your connection/);
    return true;
  });

  stubFetch(t, async () => new Response('not JSON', { status: 200 }));
  await assert.rejects(request('/notes'), (error) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.code, 'INVALID_RESPONSE');
    assert.equal(error.status, 200);
    return true;
  });
});

test('protected 401 responses dispatch only one expired-session event', async (t) => {
  const originalWindow = globalThis.window;
  const events = [];
  globalThis.window = {
    dispatchEvent(event) {
      events.push(event.type);
    },
  };
  t.after(() => {
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  });
  stubFetch(t, async () => jsonResponse(401, {
    error: { code: 'AUTHENTICATION_REQUIRED', message: 'Authentication required' },
  }));

  await assert.rejects(request('/notes'), { status: 401 });
  await assert.rejects(request('/activity'), { status: 401 });
  assert.deepEqual(events, ['auth:expired']);
});

test('profile updates use the authenticated profile API without sending extra fields', async (t) => {
  let requestDetails;
  stubFetch(t, async (url, options) => {
    requestDetails = { url, options };
    return jsonResponse(200, {
      profile: {
        id: 'user-123',
        name: 'Amina Example',
        email: 'person@example.com',
        createdAt: '2025-03-10T12:00:00.000Z',
      },
    });
  });

  const result = await profileApi.update({ name: 'Amina Example' });
  assert.equal(requestDetails.url.endsWith('/profile'), true);
  assert.equal(requestDetails.options.method, 'PATCH');
  assert.deepEqual(JSON.parse(requestDetails.options.body), { name: 'Amina Example' });
  assert.equal(requestDetails.options.credentials, 'include');
  assert.equal(result.profile.name, 'Amina Example');
});
