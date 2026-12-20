import { apiGet } from './client.js';

export function fetchOverview({ service, from, to, q }, { signal } = {}) {
  return apiGet('/api/overview', {
    signal,
    params: {
      service: service && service !== 'all' ? service : undefined,
      from,
      to,
      q,
    },
  });
}

export function fetchServices({ signal } = {}) {
  return apiGet('/api/services', { signal });
}

export function fetchDataQuality({ signal } = {}) {
  return apiGet('/api/data-quality', { signal });
}
