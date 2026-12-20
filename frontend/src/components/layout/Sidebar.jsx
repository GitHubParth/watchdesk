export default function Sidebar({
  view,
  onChangeView,
  services,
  activeService,
  onSelectService,
  issueCount,
  reconSummary,
  open,
  onClose,
}) {
  return (
    <>
      <aside id="sidebar" className={`sidebar ${open ? 'open' : ''}`} aria-label="Primary navigation">
        <div className="brand">
          <svg className="brand-mark" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <rect x="2" y="2" width="20" height="20" rx="5" fill="#1b6c80" />
            <path
              d="M5.5 13h3l2-5 3 8.5 2-3.5h3"
              stroke="#ffffff"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <div className="brand-text">
            <div className="brand-name">Watchdesk</div>
            <div className="brand-scope">prod · 4 regions</div>
          </div>
        </div>

        <nav className="nav-group" aria-label="Views">
          <button
            className="nav-item"
            type="button"
            aria-current={view === 'overview' ? 'page' : undefined}
            onClick={() => onChangeView('overview')}
          >
            <span className="nav-item-main">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="7" height="7" rx="1" />
                <rect x="14" y="3" width="7" height="7" rx="1" />
                <rect x="3" y="14" width="7" height="7" rx="1" />
                <rect x="14" y="14" width="7" height="7" rx="1" />
              </svg>
              Overview
            </span>
          </button>

          <button
            className="nav-item"
            type="button"
            aria-current={view === 'log' ? 'page' : undefined}
            onClick={() => onChangeView('log')}
          >
            <span className="nav-item-main">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
                <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
              </svg>
              Daily log
            </span>
          </button>

          <button
            className="nav-item"
            type="button"
            aria-current={view === 'quality' ? 'page' : undefined}
            onClick={() => onChangeView('quality')}
          >
            <span className="nav-item-main">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3 4 7v6c0 5 3.4 8.4 8 9 4.6-.6 8-4 8-9V7l-8-4Z" />
                <path d="M12 8v5M12 16h.01" />
              </svg>
              Data quality
            </span>
            {issueCount > 0 && <span className="nav-count">{issueCount}</span>}
          </button>
        </nav>

        <div className="nav-divider" />
        <div className="nav-label">Services</div>
        <div className="nav-group" role="group" aria-label="Filter by service">
          {services.map((s) => {
            const selected = activeService === s.service;
            const isCrit = s.trend.status === 'critical';
            const rate = s.trend.latestErrRate != null ? `${s.trend.latestErrRate.toFixed(1)}%` : '—';
            return (
              <button
                key={s.service}
                type="button"
                className={`svc-nav-item ${isCrit ? 'is-critical' : ''}`}
                aria-pressed={selected}
                onClick={() => onSelectService(s.service)}
              >
                <span className="svc-nav-left">
                  <span className={`status-dot ${s.trend.status}`} />
                  <span className="svc-nav-name">{s.service}</span>
                </span>
                <span className="svc-nav-rate">{rate}</span>
              </button>
            );
          })}
        </div>

        <div className="sidebar-foot">
          <strong>service-usage.json</strong>
          <span>{reconSummary || 'Reconciling dataset…'}</span>
        </div>
      </aside>
      <div className={`sidebar-backdrop ${open ? 'open' : ''}`} onClick={onClose} />
    </>
  );
}
