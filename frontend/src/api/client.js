export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080'
).replace(/\/+$/, '');

const TOKEN_STORAGE_KEY = 'hookrelay_token';

export function getStoredToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

let slowRequestListeners = new Set();
let activeSlowTimers = 0;

export function subscribeSlowRequest(listener) {
  slowRequestListeners.add(listener);
  return () => slowRequestListeners.delete(listener);
}

function notifySlow(isSlow) {
  slowRequestListeners.forEach((fn) => fn(isSlow));
}

export class ApiError extends Error {
  constructor(message, status, fieldErrors = null) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

async function request(path, { method = 'GET', body, headers = {}, auth = true } = {}) {
  const token = getStoredToken();
  const reqHeaders = { ...headers };

  if (body !== undefined) {
    reqHeaders['Content-Type'] = 'application/json';
  }
  if (auth && token) {
    reqHeaders['Authorization'] = `Bearer ${token}`;
  }

  let markedSlow = false;
  const slowTimer = setTimeout(() => {
    markedSlow = true;
    activeSlowTimers += 1;
    notifySlow(true);
  }, 3500);

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: reqHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    const contentType = response.headers.get('content-type') || '';
    const hasJson =
      contentType.includes('application/json') ||
      contentType.includes('application/problem+json');
    const data = hasJson ? await response.json().catch(() => null) : null;

    if (!response.ok) {
      let message =
        data?.detail || data?.message || data?.title || `Request failed (${response.status})`;
      if (data?.errors && typeof data.errors === 'object') {
        const firstError = Object.values(data.errors)[0];
        if (firstError) {
          message = firstError;
        }
      }
      throw new ApiError(message, response.status, data?.errors || null);
    }

    return data;
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    throw new ApiError(
      'Unable to reach the HookRelay server. Please verify the backend is running.',
      0
    );
  } finally {
    clearTimeout(slowTimer);
    if (markedSlow) {
      activeSlowTimers = Math.max(0, activeSlowTimers - 1);
      if (activeSlowTimers === 0) {
        notifySlow(false);
      }
    }
  }
}

export const api = {
  // Auth
  register: (email, password) =>
    request('/api/v1/auth/register', { method: 'POST', body: { email, password }, auth: false }),
  login: (email, password) =>
    request('/api/v1/auth/login', { method: 'POST', body: { email, password }, auth: false }),
  me: () => request('/api/v1/auth/me'),

  // Endpoints
  listEndpoints: () => request('/api/v1/endpoints'),
  createEndpoint: (payload) =>
    request('/api/v1/endpoints', { method: 'POST', body: payload }),
  updateEndpoint: (id, payload) =>
    request(`/api/v1/endpoints/${id}`, { method: 'PUT', body: payload }),
  rotateEndpointSecret: (id) =>
    request(`/api/v1/endpoints/${id}/rotate-secret`, { method: 'POST' }),
  deleteEndpoint: (id) =>
    request(`/api/v1/endpoints/${id}`, { method: 'DELETE' }),
  replayDeadForEndpoint: (id) =>
    request(`/api/v1/endpoints/${id}/replay-dead`, { method: 'POST' }),

  // Events
  ingestEvent: (payload, idempotencyKey) =>
    request('/api/v1/events', {
      method: 'POST',
      body: payload,
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
    }),
  listEvents: () => request('/api/v1/events'),

  // Deliveries
  listDeliveries: (status) => {
    const query = status && status !== 'ALL' ? `?status=${encodeURIComponent(status)}` : '';
    return request(`/api/v1/deliveries${query}`);
  },
  getDeliveryAttempts: (id) => request(`/api/v1/deliveries/${id}/attempts`),
  replayDelivery: (id) => request(`/api/v1/deliveries/${id}/replay`, { method: 'POST' }),

  // Admin
  listUsers: () => request('/api/v1/admin/users'),
  createClientUser: (email, password) =>
    request('/api/v1/admin/users', { method: 'POST', body: { email, password } }),
};
