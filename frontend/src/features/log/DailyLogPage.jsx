import { useMemo, useState } from 'react';
import EmptyState from '../../components/ui/EmptyState.jsx';
import StatusPill from '../../components/ui/StatusPill.jsx';
import { DAILY_LOG_PAGE_SIZE } from '../../config/env.js';
import { fmtInt, fmtMoney } from '../../utils/format.js';

export default function DailyLogPage({ rows }) {
  const [sort, setSort] = useState({ key: 'date', dir: 'desc' });
  const [page, setPage] = useState(1);

  const sorted = useMemo(() => {
    const dir = sort.dir === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
      if (sort.key === 'date' || sort.key === 'service' || sort.key === 'region') {
        return String(a[sort.key]).localeCompare(String(b[sort.key])) * dir || a.service.localeCompare(b.service);
      }
      return ((a[sort.key] ?? -Infinity) - (b[sort.key] ?? -Infinity)) * dir;
    });
  }, [rows, sort]);

  const total = sorted.length;
  const maxPage = Math.max(1, Math.ceil(total / DAILY_LOG_PAGE_SIZE));
  const safePage = Math.min(page, maxPage);
  const start = (safePage - 1) * DAILY_LOG_PAGE_SIZE;
  const pageRows = sorted.slice(start, start + DAILY_LOG_PAGE_SIZE);

  function toggleSort(key) {
    setPage(1);
    setSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: key === 'date' || key === 'requests' || key === 'errors' ? 'desc' : 'asc' }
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

  if (total === 0) {
    return <EmptyState message="No daily records match these filters." />;
  }

  return (
    <div className="panel">
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {renderHeader('date', 'Date', false)}
              {renderHeader('service', 'Service', false)}
              {renderHeader('region', 'Region', false)}
              {renderHeader('requests', 'Requests', true)}
              {renderHeader('errors', 'Errors', true)}
              {renderHeader('error_rate', 'Error rate', true)}
              {renderHeader('p95_ms', 'P95 latency', true)}
              {renderHeader('cost_usd', 'Spend (USD)', true)}
              <th>Data flags</th>
            </tr>
          </thead>
          <tbody>
            {pageRows.map((r) => {
              const errPct = r.error_rate != null ? r.error_rate * 100 : null;
              const isHigh = errPct != null && errPct >= 1.5;
              return (
                <tr key={`${r.date}-${r.service}`}>
                  <td className="mono sticky-col">{r.date}</td>
                  <td className="mono" style={{ fontWeight: 500 }}>{r.service}</td>
                  <td className="mono" style={{ color: 'var(--faint)' }}>{r.region}</td>
                  <td className="n num mono">{fmtInt(r.requests)}</td>
                  <td className={`n num mono ${isHigh ? 'cell-bad' : ''}`}>{fmtInt(r.errors)}</td>
                  <td className={`n num mono ${isHigh ? 'cell-bad' : ''}`}>
                    {errPct != null ? `${errPct.toFixed(2)}%` : '—'}
                  </td>
                  <td className="n num mono">
                    {r.p95_ms != null ? `${r.p95_ms.toLocaleString('en-US')} ms` : <span className="cell-dash">—</span>}
                  </td>
                  <td className="n num mono">
                    {r.cost_usd != null ? fmtMoney(r.cost_usd, 2) : <span className="cell-dash">—</span>}
                  </td>
                  <td>
                    {r.flags.length > 0 ? (
                      r.flags.map((f) => (
                        <StatusPill key={f} tone="warn" style={{ marginRight: 4 }}>
                          {f === 'missing_p95'
                            ? 'null p95'
                            : f === 'negative_cost'
                              ? `neg cost (${r.raw_cost_usd})`
                              : f.replace(/_/g, ' ')}
                        </StatusPill>
                      ))
                    ) : (
                      <span style={{ color: 'var(--faint)', fontSize: 12 }}>ok</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="pager">
        <span className="num">
          Showing {start + 1}–{Math.min(start + DAILY_LOG_PAGE_SIZE, total)} of {total}
        </span>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn sm" type="button" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
            Previous
          </button>
          <button className="btn sm" type="button" disabled={safePage >= maxPage} onClick={() => setPage((p) => Math.min(maxPage, p + 1))}>
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
