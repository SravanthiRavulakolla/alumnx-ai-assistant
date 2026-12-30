const BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

async function request(path, options = {}) {
  const url = `${BASE_URL}${path}`;
  const isFormData = options.body instanceof FormData;

  const res = await fetch(url, {
    ...options,
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(options.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  health: () => request('/api/health'),

  listSessions: (userId, q = '') => {
    const params = new URLSearchParams();
    if (userId) params.set('userId', userId);
    if (q) params.set('q', q);
    return request(`/api/sessions?${params.toString()}`);
  },

  createSession: (userId, title = 'New Conversation', sessionId) =>
    request('/api/sessions', {
      method: 'POST',
      body: JSON.stringify({ userId, title, sessionId }),
    }),

  getSession: (sessionId) => request(`/api/sessions/${encodeURIComponent(sessionId)}`),

  deleteSession: (sessionId) =>
    request(`/api/sessions/${encodeURIComponent(sessionId)}`, { method: 'DELETE' }),

  sendMessage: ({ sessionId, userId, message }) =>
    request('/api/chat', {
      method: 'POST',
      body: JSON.stringify({ sessionId, userId, message }),
    }),

  uploadResume: ({ sessionId, userId, file, note = '' }) => {
    const formData = new FormData();
    formData.append('resume', file);
    formData.append('sessionId', sessionId);
    formData.append('userId', userId);
    if (note) formData.append('note', note);
    return request('/api/chat/resume', {
      method: 'POST',
      body: formData,
    });
  },

  submitFeedback: (messageId, feedback) =>
    request(`/api/messages/${encodeURIComponent(messageId)}/feedback`, {
      method: 'POST',
      body: JSON.stringify({ feedback }),
    }),

  // Analytics endpoints
  getOverview: () => request('/api/analytics/overview'),
  getDisagreements: () => request('/api/analytics/disagreements'),
  getUnanswered: () => request('/api/analytics/unanswered'),
  getAnalyticsSessions: ({ q = '', category = 'All' } = {}) => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (category && category !== 'All') params.set('category', category);
    return request(`/api/analytics/sessions?${params.toString()}`);
  },
  getAnalyticsSessionDetail: (sessionId) =>
    request(`/api/analytics/sessions/${encodeURIComponent(sessionId)}`),
};
