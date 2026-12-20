import { useMemo } from 'react';
import StatusPill from '../../components/ui/StatusPill.jsx';

export default function TriagePanel({ insights, activeService, onSelectService, onNavigateView }) {
  const queue = useMemo(() => {
    const items = [];
    const crit = insights.find((i) => i.severity === 'critical' || i.severity === 'warning');
    if (crit) {
      items.push({
        priority: '1. Urgent',
        tone: 'neg',
        title: `${crit.service} regression`,
        desc: crit.detail,
        actionLabel: activeService === crit.service ? 'Open daily rows' : `Inspect ${crit.service}`,
        onAction: () =>
          activeService === crit.service
            ? onNavigateView('log')
            : onSelectService(crit.service, { forceSelect: true }),
      });
    }
    const dqNote = insights.find((i) => i.kind === 'data_quality');
    if (dqNote) {
      items.push({
        priority: `${items.length + 1}. Verify data`,
        tone: 'warn',
        title: dqNote.headline,
        desc: dqNote.detail,
        actionLabel: 'Review audit ledger',
        onAction: () => onNavigateView('quality'),
      });
    }
    const eff = insights.find((i) => i.kind === 'efficiency');
    if (eff) {
      items.push({
        priority: `${items.length + 1}. Later`,
        tone: 'neutral',
        title: `${eff.service} unit cost outlier`,
        desc: eff.detail,
        actionLabel: eff.actionLabel,
        onAction: () => onSelectService(eff.actionService, { forceSelect: true }),
      });
    }
    return items;
  }, [insights, activeService, onNavigateView, onSelectService]);

  return (
    <div className="panel">
      <div className="panel-head">
        <h2>Morning triage order</h2>
        <span className="panel-meta">{queue.length} items</span>
      </div>
      <div className="signal-list">
        {queue.map((item) => (
          <div className="signal-item" key={item.priority}>
            <div className="signal-head">
              <div className="signal-title">{item.title}</div>
              <StatusPill tone={item.tone}>{item.priority}</StatusPill>
            </div>
            <p className="signal-desc">{item.desc}</p>
            <button type="button" className="card-link" onClick={item.onAction}>
              {item.actionLabel} →
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
