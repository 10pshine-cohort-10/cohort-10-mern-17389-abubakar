const API_URL = import.meta.env?.VITE_API_URL || 'http://127.0.0.1:4000/api';
let sessionExpiryDispatched = false;

const statusMessages = {
  400: 'Please check your information and try again.',
  401: 'Please sign in to continue.',
  403: 'You do not have permission to perform this action.',
  404: 'We could not find what you requested.',
  409: 'This request conflicts with existing information.',
  422: 'Please check the information you entered.',
  429: 'Too many requests. Please wait a moment and try again.',
};

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'REQUEST_FAILED', requestId = null, details } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.requestId = requestId;
    if (details !== undefined) this.details = details;
  }
}

function isProtectedRequest(path) {
  return path.startsWith('/notes') || path.startsWith('/activity') || path.startsWith('/profile');
}

function errorMessageFor(status, payload, path) {
  const code = payload?.code;
  if (status === 401 && code === 'INVALID_CREDENTIALS') {
    return 'Invalid email or password.';
  }
  if (status === 401 && isProtectedRequest(path)) {
    return 'Your session has expired. Please sign in again.';
  }
  if (status === 400 || status === 404 || status === 409 || status === 422) {
    return payload?.message || statusMessages[status];
  }
  if (status === 401 || status === 403 || status === 429) {
    return statusMessages[status];
  }
  if (status === 503) {
    return 'The service is temporarily unavailable. Please try again shortly.';
  }
  if (status >= 500) {
    return 'Something went wrong on our end. Please try again.';
  }
  return payload?.message || `Request failed (${status}).`;
}

export async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
    });
  } catch {
    throw new ApiError('Could not reach the service. Check your connection and try again.', {
      code: 'NETWORK_ERROR',
    });
  }

  let data;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    if (response.status === 401 && isProtectedRequest(path) && !sessionExpiryDispatched) {
      sessionExpiryDispatched = true;
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('auth:expired'));
      }
    }

    throw new ApiError(errorMessageFor(response.status, data?.error || data, path), {
      status: response.status,
      code: data?.error?.code || `HTTP_${response.status}`,
      requestId: data?.error?.requestId || response.headers.get('x-request-id'),
      details: data?.error?.details,
    });
  }

  if (data === null) {
    throw new ApiError('The service returned an invalid response. Please try again.', {
      status: response.status,
      code: 'INVALID_RESPONSE',
      requestId: response.headers.get('x-request-id'),
    });
  }

  if (path.startsWith('/auth/login') || path.startsWith('/auth/signup')) {
    sessionExpiryDispatched = false;
  }
  return data;
}

export const notesApi = {
  list: () => request('/notes'),
  create: (note) => request('/notes', { method: 'POST', body: JSON.stringify(note) }),
  update: (id, note) =>
    request(`/notes/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(note),
    }),
  remove: (id) => request(`/notes/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

export const authApi = {
  signup: (credentials) => request('/auth/signup', { method: 'POST', body: JSON.stringify(credentials) }),
  login: (credentials) => request('/auth/login', { method: 'POST', body: JSON.stringify(credentials) }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  me: () => request('/auth/me'),
};

export const activityApi = {
  list: ({ page = 1, limit = 20, category = 'all' } = {}) => {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(limit),
      category,
    });
    return request(`/activity?${params}`);
  },
};

export const profileApi = {
  get: () => request('/profile'),
  update: (profile) => request('/profile', {
    method: 'PATCH',
    body: JSON.stringify(profile),
  }),
  changePassword: (passwords) => request('/profile/password', {
    method: 'PATCH',
    body: JSON.stringify(passwords),
  }),
};
