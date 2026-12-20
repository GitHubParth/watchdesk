import StatusPill from '../../components/ui/StatusPill.jsx';
import { fmtInt, shortDate } from '../../utils/format.js';

export default function AlertBanner({ insight, concentration, serviceCount, range, onInspect }) {
  if (insight) {
    return (
      <section className="finding-banner" aria-label="Automated alert">
        <div className="finding-body">
          <div className="finding-title">
            <StatusPill tone="neg">
              {insight.severity === 'critical' ? 'Critical regression' : 'Watch'}
            </StatusPill>
            <span>{insight.headline}</span>
          </div>
          <p className="finding-detail">
            {insight.detail}
            {concentration && concentration.service === insight.service && (
              <>
                {' '}
                On {shortDate(concentration.date)}, {concentration.service} generated{' '}
                <strong>{concentration.sharePct.toFixed(1)}%</strong> of all fleet errors (
                {fmtInt(concentration.errors)} of {fmtInt(concentration.totalErrors)}).
              </>
            )}
          </p>
        </div>
        <button
          className="btn danger-outline"
          type="button"
          onClick={() => onInspect(insight.actionService)}
        >
          {insight.actionLabel} →
        </button>
      </section>
    );
  }

  return (
    <section className="finding-banner is-ok" aria-label="Service status">
      <div className="finding-body">
        <div className="finding-title">
          <StatusPill tone="pos">Stable</StatusPill>
          <span>No active regressions detected in this view</span>
        </div>
        <p className="finding-detail">
          All {serviceCount} shown service{serviceCount === 1 ? '' : 's'} remain within baseline
          error and latency bounds across {shortDate(range.from)}–{shortDate(range.to)}.
        </p>
      </div>
    </section>
  );
}
