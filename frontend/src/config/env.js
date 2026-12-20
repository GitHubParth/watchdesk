export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'
).replace(/\/+$/, '');

export const DATE_PRESETS = [7, 14, 30];

export const DEFAULT_DATE_RANGE = {
  from: '2026-10-01',
  to: '2026-10-30',
};

export const DAILY_LOG_PAGE_SIZE = 30;
