const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function shortDate(iso) {
  if (!iso) return '—';
  const [, m, d] = iso.split('-');
  return `${MONTHS[Number(m) - 1]} ${Number(d)}`;
}

export function fmtInt(v) {
  return v == null || !Number.isFinite(v) ? '—' : Math.round(v).toLocaleString('en-US');
}

export function fmtCompact(v) {
  if (v == null || !Number.isFinite(v)) return '—';
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}k`;
  return String(Math.round(v));
}

export function fmtMoney(v, decimals = 2) {
  if (v == null || !Number.isFinite(v)) return '—';
  const sign = v < 0 ? '−' : '';
  return `${sign}$${Math.abs(v).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function fmtPct(v, decimals = 2) {
  if (v == null || !Number.isFinite(v)) return '—';
  return `${v.toFixed(decimals)}%`;
}

export function fmtMs(v) {
  if (v == null || !Number.isFinite(v)) return '—';
  return `${Math.round(v).toLocaleString('en-US')} ms`;
}

export function computeDelta(comparison, key, lowerIsBetter, formatDiff) {
  if (!comparison) return null;
  const cur = comparison.current[key];
  const base = comparison.baseline[key];
  if (cur == null || base == null || base === 0) return null;
  const diff = cur - base;
  if (Math.abs(diff) < (key === 'errorRate' ? 0.01 : 0.5)) {
    return { text: `Flat vs ${comparison.baselineLabel}`, tone: 'neutral', value: '' };
  }
  const isBad = lowerIsBetter ? diff > 0 : diff < 0;
  return {
    value: formatDiff(diff),
    tone: isBad ? 'bad' : 'good',
    baseline: comparison.baselineLabel,
  };
}
