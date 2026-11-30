const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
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
    throw new Error(data.message || `Request failed (${response.status})`);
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
