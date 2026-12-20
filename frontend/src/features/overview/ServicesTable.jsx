import { useMemo, useState } from 'react';
import StatusPill from '../../components/ui/StatusPill.jsx';
import { fmtCompact, fmtMoney, fmtPct } from '../../utils/format.js';

const STATUS_ORDER = { critical: 0, watch: 1, stable: 2 };

export default function ServicesTable({ services, totalServices, activeService, onSelectService }) {
  const [sort, setSort] = useState({ key: 'status', dir: 'asc' });

  const sortedServices = useMemo(() => {
    const dir = sort.dir === 'asc' ? 1 : -1;
    return [...services].sort((a, b) => {
      if (sort.key === 'service') return a.service.localeCompare(b.service) * dir;
      if (sort.key === 'status') {
        return (
          ((STATUS_ORDER[a.trend.status] ?? 2) - (STATUS_ORDER[b.trend.status] ?? 2)) * dir ||
          (b.errorRate ?? 0) - (a.errorRate ?? 0)
        );
      }
      return ((a[sort.key] ?? -Infinity) - (b[sort.key] ?? -Infinity)) * dir;
    });
  }, [services, sort]);

  const maxErrShare = Math.max(1, ...services.map((s) => s.errorSharePct || 0));

  function toggleSort(key) {
    setSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: key === 'service' || key === 'status' ? 'asc' : 'desc' }
    );
  }

  function renderHeader(key, label, isNum) {
    return (
      <th className={`sortable ${isNum ? 'n' : ''}`} onClick={() => toggleSort(key)}>
        {label}
        {sort.key === key && <span className="sort-ind">{sort.dir === 'asc' ? '▲' : '▼'}</span>}
      </th>
    );
  }

  return (
    <div className="panel">
      <div className="panel-head">
        <h2>Services breakdown</h2>
        <span className="panel-meta">
          {services.length} of {totalServices} · click row to isolate
        </span>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {renderHeader('service', 'Service', false)}
              {renderHeader('status', 'Status', false)}
              {renderHeader('requests', 'Requests', true)}
              {renderHeader('errorRate', 'Error rate', true)}
              {renderHeader('avgP95', 'Avg p95', true)}
              {renderHeader('costUsd', 'Spend', true)}
              {renderHeader('costPer1k', '$/1k req', true)}
            </tr>
          </thead>
          <tbody>
            {sortedServices.map((s) => {
              const st = s.trend.status;
              const tone = st === 'critical' ? 'neg' : st === 'watch' ? 'warn' : 'neutral';
              const pillText =
                st === 'critical'
                  ? `Degrading (${s.trend.streakDays}d)`
                  : st === 'watch'
                    ? 'Watch'
                    : 'Stable';
              const shareWidth = Math.max(3, Math.round((s.errorSharePct / maxErrShare) * 100));

              return (
                <tr
                  key={s.service}
                  className="clickable"
                  aria-selected={activeService === s.service}
                  onClick={() => onSelectService(s.service)}
                >
                  <td className="sticky-col">
                    <div className="svc-cell">
                      <span className="svc-slug">{s.service}</span>
                      <span className="svc-region">
                        {s.region}
                        {s.missingDates.length ? ` · ${s.missingDates.length} gap` : ''}
                      </span>
                    </div>
                  </td>
                  <td>
                    <StatusPill tone={tone}>{pillText}</StatusPill>
                  </td>
                  <td className="n num mono">
                    {fmtCompact(s.requests)}
                    <span className="cell-sub">{fmtCompact(s.requestsPerDay)}/d</span>
                  </td>
                  <td className={`n num mono ${st === 'critical' ? 'cell-bad' : ''}`}>
                    {fmtPct(s.errorRate, 2)}
                    <div className="err-share-row">
                      <span className="err-share-track" aria-hidden="true">
                        <span
                          className={`err-share-fill ${st === 'critical' ? 'critical' : ''}`}
                          style={{ width: `${shareWidth}%` }}
                        />
                      </span>
                      <span className="cell-sub">{s.errorSharePct.toFixed(1)}%</span>
                    </div>
                  </td>
                  <td className="n num mono">
                    {s.avgP95 != null ? (
                      `${Math.round(s.avgP95)} ms`
                    ) : (
                      <span className="cell-dash">—</span>
                    )}
                  </td>
                  <td className="n num mono">
                    {s.costUsd != null ? (
                      fmtMoney(s.costUsd, 2)
                    ) : (
                      <span className="cell-dash">—</span>
                    )}
                  </td>
                  <td className="n num mono">
                    {s.costPer1k != null ? (
                      `$${s.costPer1k.toFixed(2)}`
                    ) : (
                      <span className="cell-dash">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
