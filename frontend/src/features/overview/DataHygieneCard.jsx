import StatusPill from '../../components/ui/StatusPill.jsx';

export default function DataHygieneCard({ dataQuality, onOpenAudit }) {
  return (
    <div className="panel">
      <div className="panel-head">
        <h2>Data hygiene</h2>
        <StatusPill tone={dataQuality.reconciliationOk ? 'pos' : 'neg'}>
          {dataQuality.reconciliationOk ? 'Reconciled' : 'Check'}
        </StatusPill>
      </div>
      <div className="recon-grid">
        <div className="recon-stat">
          <div className="val">
            {dataQuality.cleanRowCount}
            <span style={{ fontSize: 13, color: 'var(--faint)' }}>
              {' '}
              / {dataQuality.expectedGridCount}
            </span>
          </div>
          <div className="lbl">Verified daily rows</div>
        </div>
        <div className="recon-stat">
          <div className="val">{dataQuality.issueCount}</div>
          <div className="lbl">Edge cases caught</div>
        </div>
      </div>
      <div className="recon-eq">
        {dataQuality.rawRowCount} raw − {dataQuality.duplicatesRemoved} dup −{' '}
        {dataQuality.quarantinedCount} quarantined = {dataQuality.cleanRowCount} valid (
        {dataQuality.missingSlotCount} missing slot)
      </div>
      <button type="button" className="card-link" onClick={onOpenAudit}>
        Open audit ledger →
      </button>
    </div>
  );
}
