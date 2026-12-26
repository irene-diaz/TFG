// Cliente HTTP del API. Ruta relativa: funciona en cualquier dominio
// porque el front se sirve desde el mismo origen que el backend.
export const API_BASE = '/api';
const TOKEN_KEY = 'miplan_token';

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function saveToken(token) {
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    /* almacenamiento no disponible */
  }
}

export function clearToken() {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* almacenamiento no disponible */
  }
}

export async function apiRequest(pathname, { method = 'GET', body, auth = false } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth) {
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${API_BASE}${pathname}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Error ${res.status}`);
  return json;
}

export const authApi = {
  register: (payload) => apiRequest('/register', { method: 'POST', body: payload }),
  login: (payload) => apiRequest('/login', { method: 'POST', body: payload }),
};

export const profileApi = {
  get: () => apiRequest('/profile', { auth: true }),
  save: (data) => apiRequest('/profile', { method: 'POST', body: { data }, auth: true }),
};

export const activitiesApi = {
  create: (payload) => apiRequest('/activities', { method: 'POST', body: payload, auth: true }),
  listByDate: (date) => apiRequest(`/activities?date=${date}`, { auth: true }),
  remove: (id) => apiRequest(`/activities/${id}`, { method: 'DELETE', auth: true }),
};

export const dailyLogsApi = {
  get: (date) => apiRequest(`/daily-logs/${date}`, { auth: true }),
  put: (date, consumed) =>
    apiRequest(`/daily-logs/${date}`, { method: 'PUT', body: { consumed }, auth: true }),
};

export const routinesApi = {
  create: (payload) => apiRequest('/routines', { method: 'POST', body: payload, auth: true }),
  list: () => apiRequest('/routines', { auth: true }),
  get: (id) => apiRequest(`/routines/${id}`, { auth: true }),
  update: (id, payload) =>
    apiRequest(`/routines/${id}`, { method: 'PUT', body: payload, auth: true }),
  remove: (id) => apiRequest(`/routines/${id}`, { method: 'DELETE', auth: true }),
};

export const sessionsApi = {
  create: (payload) => apiRequest('/sessions', { method: 'POST', body: payload, auth: true }),
  listRecent: () => apiRequest('/sessions', { auth: true }),
  listByDate: (date) => apiRequest(`/sessions?date=${date}`, { auth: true }),
  listRange: (from, to) => apiRequest(`/sessions?from=${from}&to=${to}`, { auth: true }),
  previous: (exerciseId) => apiRequest(`/sessions/previous/${exerciseId}`, { auth: true }),
  listWithExercises: () => apiRequest('/sessions?withExercises=1', { auth: true }),
  get: (id) => apiRequest(`/sessions/${id}`, { auth: true }),
  remove: (id) => apiRequest(`/sessions/${id}`, { method: 'DELETE', auth: true }),
};

export const weightApi = {
  upsert: (payload) => apiRequest('/weight-logs', { method: 'POST', body: payload, auth: true }),
  list: (limit = 90) => apiRequest(`/weight-logs?limit=${limit}`, { auth: true }),
  remove: (id) => apiRequest(`/weight-logs/${id}`, { method: 'DELETE', auth: true }),
};

export const resultsApi = {
  create: (payload) => apiRequest('/results', { method: 'POST', body: payload, auth: true }),
  list: (page = 1, perPage = 20) =>
    apiRequest(`/results?page=${page}&perPage=${perPage}`, { auth: true }),
  get: (id) => apiRequest(`/results/${id}`, { auth: true }),
  remove: (id) => apiRequest(`/results/${id}`, { method: 'DELETE', auth: true }),
};
