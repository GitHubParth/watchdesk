import { useState } from 'react';
import { shortDate } from '../../utils/format.js';

export default function HealthStrip({ healthMatrix, dates, activeService, onSelectService }) {
  const [tip, setTip] = useState(null);
  const cols = dates.length || 1;
  const firstLbl = shortDate(dates[0]);
  const midLbl = shortDate(dates[Math.floor((dates.length - 1) / 2)]);
  const lastLbl = shortDate(dates[dates.length - 1]);

  function showTip(target, text) {
    const rect = target.getBoundingClientRect();
    const x = Math.max(12, Math.min(window.innerWidth - 340, rect.left + rect.width / 2 - 110));
    const y = Math.max(12, rect.top - 42);
    setTip({ text, x, y });
  }

  return (
    <div className="matrix-wrap">
      {healthMatrix.map((row) => {
        const isCrit = row.status === 'critical';
        const isSelected = activeService === row.service;
        return (
          <div className={`matrix-row ${isSelected ? 'is-selected' : ''}`} key={row.service}>
            <button
              type="button"
              className={`matrix-svc ${isCrit ? 'is-critical' : ''}`}
              onClick={() => onSelectService(row.service)}
            >
              {row.service}
            </button>
            <div
              className="matrix-cells"
              style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
            >
              {row.cells.map((c) => {
                const detail =
                  c.state === 'missing'
                    ? 'Missing row (see Data quality)'
                    : `${c.errorRate != null ? `${c.errorRate.toFixed(2)}% err` : '—'} · ${
                        c.p95_ms != null ? `${c.p95_ms} ms` : 'null p95'
                      } · ${c.cost_usd != null ? `$${c.cost_usd.toFixed(2)}` : 'cost excluded'}`;
                const tipText = `${row.service} · ${shortDate(c.date)} — ${detail}`;
                return (
                  <button
                    key={c.date}
                    type="button"
                    className={`m-cell ${c.state} ${c.hasDataIssue ? 'has-flag' : ''}`}
                    aria-label={tipText}
                    onMouseEnter={(e) => showTip(e.currentTarget, tipText)}
                    onFocus={(e) => showTip(e.currentTarget, tipText)}
                    onMouseLeave={() => setTip(null)}
                    onBlur={() => setTip(null)}
                    onClick={() => onSelectService(row.service)}
                  />
                );
              })}
            </div>
            <span className={`matrix-val ${isCrit ? 'critical' : ''}`}>
              {row.latestErrRate != null ? `${row.latestErrRate.toFixed(1)}%` : '—'}
            </span>
          </div>
        );
      })}

      <div className="matrix-axis">
        <span />
        <div className="matrix-axis-labels">
          <span>{firstLbl}</span>
          <span>{dates.length > 5 ? midLbl : ''}</span>
          <span className="matrix-axis-latest">{lastLbl}</span>
        </div>
        <span style={{ textAlign: 'right' }}>latest</span>
      </div>

      <div className="matrix-legend">
        <span className="legend-item">
          <span className="legend-swatch ok" />
          Baseline
        </span>
        <span className="legend-item">
          <span className="legend-swatch elevated" />
          Elevated
        </span>
        <span className="legend-item">
          <span className="legend-swatch critical" />
          Critical
        </span>
        <span className="legend-item">
          <span className="legend-swatch missing" />
          Gap
        </span>
        <span className="legend-item">
          <span className="legend-swatch flag" />
          Data note
        </span>
      </div>

      {tip && (
        <div className="matrix-tooltip show" role="tooltip" style={{ left: tip.x, top: tip.y }}>
          {tip.text}
        </div>
      )}
    </div>
  );
}
