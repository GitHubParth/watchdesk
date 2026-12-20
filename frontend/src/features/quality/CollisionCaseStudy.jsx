import StatusPill from '../../components/ui/StatusPill.jsx';
import { fmtInt, fmtMoney, fmtMs } from '../../utils/format.js';

export default function CollisionCaseStudy({ quarantined, payOct19, gwOct16 }) {
  return (
    <div className="panel" style={{ marginBottom: 'var(--gap)' }}>
      <div className="panel-head">
        <h2>
          Case study: why row {quarantined.rowNumber} ("{quarantined.record.service}" on{' '}
          {quarantined.record.date}) was quarantined
        </h2>
        <StatusPill tone="neg">Requires confirmation</StatusPill>
      </div>
      <p style={{ fontSize: 13.5, color: 'var(--muted)', lineHeight: '20px' }}>
        A naive script that lowercases service names and deduplicates would either corrupt{' '}
        <span className="mono">payments-api</span> or drop{' '}
        <span className="mono">web-gateway</span>'s Oct 19 traffic. Watchdesk quarantines row{' '}
        {quarantined.rowNumber} rather than silently mutating attribution:
      </p>
      <div className="compare-grid">
        <div className="compare-card quarantined">
          <h3>
            "{quarantined.record.service}" (quarantined row {quarantined.rowNumber})
          </h3>
          <div className="compare-row"><span>Date</span><strong>{quarantined.record.date}</strong></div>
          <div className="compare-row"><span>Region</span><strong>{quarantined.record.region}</strong></div>
          <div className="compare-row"><span>Requests</span><strong className="match-hint">{fmtInt(quarantined.record.requests)}</strong></div>
          <div className="compare-row"><span>P95 latency</span><strong className="match-hint">{fmtMs(quarantined.record.p95_ms)}</strong></div>
          <div className="compare-row"><span>Cost</span><strong className="match-hint">{fmtMoney(quarantined.record.cost_usd, 2)}</strong></div>
        </div>

        <div className="compare-card">
          <h3>payments-api (valid Oct 19 row)</h3>
          <div className="compare-row"><span>Date</span><strong>{payOct19?.date}</strong></div>
          <div className="compare-row"><span>Region</span><strong>{payOct19?.region}</strong></div>
          <div className="compare-row"><span>Requests</span><strong>{fmtInt(payOct19?.requests)}</strong></div>
          <div className="compare-row"><span>P95 latency</span><strong>{fmtMs(payOct19?.p95_ms)}</strong></div>
          <div className="compare-row"><span>Cost</span><strong>{fmtMoney(payOct19?.cost_usd, 2)}</strong></div>
        </div>

        <div className="compare-card">
          <h3>web-gateway (typical Fri Oct 16)</h3>
          <div className="compare-row"><span>Date</span><strong>2026-10-19 missing</strong></div>
          <div className="compare-row"><span>Region</span><strong>{gwOct16?.region}</strong></div>
          <div className="compare-row"><span>Requests</span><strong className="match-hint">{fmtInt(gwOct16?.requests)}</strong></div>
          <div className="compare-row"><span>P95 latency</span><strong className="match-hint">{fmtMs(gwOct16?.p95_ms)}</strong></div>
          <div className="compare-row"><span>Cost</span><strong className="match-hint">{fmtMoney(gwOct16?.cost_usd, 2)}</strong></div>
        </div>
      </div>
    </div>
  );
}
