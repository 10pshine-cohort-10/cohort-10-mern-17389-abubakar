const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:4000/api';

async function request(path, options = {}) {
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
    throw new Error('Could not reach the Notes API. Check that the backend is running.');
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error(`The Notes API returned an invalid response (${response.status}).`);
  }

  if (!response.ok) {
    if (response.status === 401 && path.startsWith('/notes') && typeof window !== 'undefined') {
      window.dispatchEvent(new Event('auth:expired'));
    }

    const error = new Error(data.message || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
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
