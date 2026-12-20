import { useState } from 'react';
import StatusPill from '../../components/ui/StatusPill.jsx';
import CollisionCaseStudy from './CollisionCaseStudy.jsx';

export default function DataQualityPage({ dataQuality, fullRows }) {
  const [sevFilter, setSevFilter] = useState('all');

  const filteredIssues =
    sevFilter === 'all'
      ? dataQuality.issues
      : dataQuality.issues.filter((i) => i.severity === sevFilter);

  const quar = dataQuality.quarantinedRows[0];
  const payOct19 = fullRows.find((r) => r.date === '2026-10-19' && r.service === 'payments-api');
  const gwOct16 = fullRows.find((r) => r.date === '2026-10-16' && r.service === 'web-gateway');

  return (
    <>
      <div className="dq-metrics">
        <div className="dq-metric"><div className="lbl">Raw records</div><div className="val">{dataQuality.rawRowCount}</div><div className="sub">service-usage.json</div></div>
        <div className="dq-metric"><div className="lbl">Duplicates removed</div><div className="val">{dataQuality.duplicatesRemoved}</div><div className="sub">Exact match dropped</div></div>
        <div className="dq-metric"><div className="lbl">Quarantined</div><div className="val">{dataQuality.quarantinedCount}</div><div className="sub">Casing collision</div></div>
        <div className="dq-metric"><div className="lbl">Clean verified</div><div className="val">{dataQuality.cleanRowCount}</div><div className="sub">{dataQuality.missingSlotCount} missing slot</div></div>
        <div className="dq-metric"><div className="lbl">Field flags</div><div className="val">{dataQuality.invalidCostCount + dataQuality.missingLatencyCount}</div><div className="sub">{dataQuality.invalidCostCount} neg cost · {dataQuality.missingLatencyCount} null p95</div></div>
      </div>

      {quar && <CollisionCaseStudy quarantined={quar} payOct19={payOct19} gwOct16={gwOct16} />}

      <div className="panel">
        <div className="panel-head">
          <h2>Audit ledger ({filteredIssues.length})</h2>
          <div className="segmented" role="group" aria-label="Filter issues by severity">
            {['all', 'critical', 'warning', 'info'].map((sev) => (
              <button
                key={sev}
                type="button"
                aria-pressed={sevFilter === sev}
                onClick={() => setSevFilter(sev)}
              >
                {sev[0].toUpperCase() + sev.slice(1)}
              </button>
            ))}
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Severity</th>
                <th>Date</th>
                <th>Service</th>
                <th>Row</th>
                <th>Issue found</th>
                <th>How Watchdesk handled it</th>
              </tr>
            </thead>
            <tbody>
              {filteredIssues.map((iss) => {
                const tone = iss.severity === 'critical' ? 'neg' : iss.severity === 'warning' ? 'warn' : 'neutral';
                return (
                  <tr key={iss.id}>
                    <td className="sticky-col"><StatusPill tone={tone}>{iss.severity}</StatusPill></td>
                    <td className="mono">{iss.date}</td>
                    <td className="mono">{iss.service}</td>
                    <td className="mono" style={{ color: 'var(--faint)' }}>{iss.rowNumber ?? '—'}</td>
                    <td>{iss.summary}</td>
                    <td style={{ color: 'var(--muted)' }}>{iss.treatment}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
