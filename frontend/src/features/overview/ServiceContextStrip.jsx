export default function ServiceContextStrip({ service, onClear }) {
  const isCrit = service.trend.status === 'critical';
  return (
    <section className="context-strip" aria-label="Focused service summary">
      <button type="button" className="btn sm ghost" onClick={onClear}>
        ← All services
      </button>
      <span className="context-sep" />
      <span className="context-item">
        Region <strong className="mono">{service.region}</strong>
      </span>
      {service.trend.refErrRate != null && service.trend.latestErrRate != null && (
        <span className="context-item">
          Error rate{' '}
          <strong className={isCrit ? 'cell-bad mono' : 'mono'}>
            {service.trend.refErrRate}% → {service.trend.latestErrRate}%
          </strong>
        </span>
      )}
      {service.trend.refP95 != null && service.trend.latestP95 != null && (
        <span className="context-item">
          P95 latency{' '}
          <strong className={isCrit ? 'cell-bad mono' : 'mono'}>
            {service.trend.refP95} ms → {service.trend.latestP95} ms
          </strong>
        </span>
      )}
      {service.costPer1k != null && (
        <span className="context-item">
          Unit cost <strong className="mono">${service.costPer1k.toFixed(2)} / 1k</strong>
        </span>
      )}
    </section>
  );
}
