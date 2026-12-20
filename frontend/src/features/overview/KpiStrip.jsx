import { computeDelta, fmtCompact, fmtInt } from '../../utils/format.js';

function splitMoney(amount) {
  if (amount == null || !Number.isFinite(amount)) return '—';
  const [whole, cents] = Math.abs(amount)
    .toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    .split('.');
  return (
    <>
      {amount < 0 ? '−' : ''}${whole}
      <small>.{cents}</small>
    </>
  );
}

function renderDelta(delta, fallback) {
  if (!delta) return fallback;
  if (delta.tone === 'neutral') return delta.text;
  return (
    <>
      <span className={delta.tone}>{delta.value}</span> vs {delta.baseline}
    </>
  );
}

export default function KpiStrip({
  kpis,
  comparison,
  metric,
  onMetricChange,
  isSelectedCrit,
  hasNegCost,
  nullLatCount,
}) {
  const errDelta = computeDelta(comparison, 'errorRate', true, (v) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2)} pts`);
  const latDelta = computeDelta(comparison, 'avgP95', true, (v) => `${v >= 0 ? '+' : '−'}${Math.abs(Math.round(v))} ms`);
  const costDelta = computeDelta(comparison, 'costUsd', true, (v) => `${v >= 0 ? '+' : '−'}$${Math.abs(v).toFixed(0)}`);
  const reqDelta = computeDelta(comparison, 'requests', false, (v) => `${v >= 0 ? '+' : '−'}${fmtCompact(Math.abs(v))}`);

  return (
    <div className="kpis" role="tablist" aria-label="Choose trend metric">
      <button
        className={`kpi ${isSelectedCrit ? 'is-alert' : ''}`}
        role="tab"
        type="button"
        aria-selected={metric === 'errorRate'}
        onClick={() => onMetricChange('errorRate')}
      >
        <span className="kpi-label">Error rate</span>
        <span className="kpi-value num">
          {kpis.errorRate != null ? (
            <>
              {kpis.errorRate.toFixed(2)}
              <small>%</small>
            </>
          ) : (
            '—'
          )}
        </span>
        <span className="kpi-sub">{renderDelta(errDelta, `${fmtInt(kpis.errors)} failed req`)}</span>
      </button>

      <button
        className={`kpi ${isSelectedCrit ? 'is-alert' : ''}`}
        role="tab"
        type="button"
        aria-selected={metric === 'avgP95'}
        onClick={() => onMetricChange('avgP95')}
      >
        <span className="kpi-label">Avg p95 latency</span>
        <span className="kpi-value num">
          {kpis.avgP95 != null ? (
            <>
              {Math.round(kpis.avgP95)}
              <small>ms</small>
            </>
          ) : (
            '—'
          )}
        </span>
        <span className="kpi-sub">
          {renderDelta(
            latDelta,
            nullLatCount ? `${nullLatCount} null excluded` : `${kpis.p95Samples} readings`
          )}
        </span>
      </button>

      <button
        className="kpi"
        role="tab"
        type="button"
        aria-selected={metric === 'costUsd'}
        onClick={() => onMetricChange('costUsd')}
      >
        <span className="kpi-label">Total spend</span>
        <span className="kpi-value num">{splitMoney(kpis.costUsd)}</span>
        <span className="kpi-sub">
          {kpis.costPer1k != null ? `$${kpis.costPer1k.toFixed(2)} / 1k req` : ''}
          {hasNegCost ? ' · 1 neg excluded' : costDelta?.value ? ` · ${costDelta.value}` : ''}
        </span>
      </button>

      <button
        className="kpi"
        role="tab"
        type="button"
        aria-selected={metric === 'requests'}
        onClick={() => onMetricChange('requests')}
      >
        <span className="kpi-label">Requests</span>
        <span className="kpi-value num">{fmtCompact(kpis.requests)}</span>
        <span className="kpi-sub">
          {renderDelta(reqDelta, `${fmtCompact(kpis.requestsPerDay)} / day avg`)}
        </span>
      </button>
    </div>
  );
}
