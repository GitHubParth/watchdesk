import { useEffect, useRef, useState } from 'react';
import Sidebar from './components/layout/Sidebar.jsx';
import Topbar from './components/layout/Topbar.jsx';
import FilterBar from './components/layout/FilterBar.jsx';
import EmptyState from './components/ui/EmptyState.jsx';
import Skeleton from './components/ui/Skeleton.jsx';
import { DEFAULT_DATE_RANGE } from './config/env.js';
import OverviewPage from './features/overview/OverviewPage.jsx';
import DailyLogPage from './features/log/DailyLogPage.jsx';
import DataQualityPage from './features/quality/DataQualityPage.jsx';
import { useDebounce } from './hooks/useDebounce.js';
import { useOverviewData } from './hooks/useOverviewData.js';
import { usePathnameRoute } from './hooks/usePathnameRoute.js';
import { downloadRowsAsCsv } from './utils/csv.js';
import { shortDate } from './utils/format.js';

export default function App() {
  const [view, navigate] = usePathnameRoute();
  const [service, setService] = useState('all');
  const [from, setFrom] = useState(DEFAULT_DATE_RANGE.from);
  const [to, setTo] = useState(DEFAULT_DATE_RANGE.to);
  const [preset, setPreset] = useState('30');
  const [searchInput, setSearchInput] = useState('');
  const [metric, setMetric] = useState('errorRate');
  const [menuOpen, setMenuOpen] = useState(false);

  const searchRef = useRef(null);
  const debouncedQuery = useDebounce(searchInput.trim(), 150);

  const { data, fullMeta, error, retry } = useOverviewData({
    service,
    from,
    to,
    q: debouncedQuery,
  });

  useEffect(() => {
    function onKeyDown(e) {
      const tag = document.activeElement?.tagName;
      if (e.key === '/' && tag !== 'INPUT' && tag !== 'SELECT') {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === 'Escape') {
        setMenuOpen(false);
        if (document.activeElement === searchRef.current) searchRef.current.blur();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  function changeView(next) {
    navigate(next);
    setMenuOpen(false);
  }

  function handleSelectService(target, opts = {}) {
    setService((prev) => (!opts.forceSelect && prev === target ? 'all' : target));
    if (view === 'quality') navigate('overview');
    setMenuOpen(false);
  }

  function applyPreset(days) {
    const end = fullMeta?.meta.fullDateRange.max || DEFAULT_DATE_RANGE.to;
    const min = fullMeta?.meta.fullDateRange.min || DEFAULT_DATE_RANGE.from;
    const endDt = new Date(`${end}T00:00:00Z`);
    endDt.setUTCDate(endDt.getUTCDate() - (days - 1));
    const startIso = endDt.toISOString().slice(0, 10);
    setPreset(String(days));
    setFrom(startIso < min ? min : startIso);
    setTo(end);
  }

  function resetFilters() {
    const min = fullMeta?.meta.fullDateRange.min || DEFAULT_DATE_RANGE.from;
    const max = fullMeta?.meta.fullDateRange.max || DEFAULT_DATE_RANGE.to;
    setService('all');
    setFrom(min);
    setTo(max);
    setPreset('30');
    setSearchInput('');
  }

  function handleExportCsv() {
    downloadRowsAsCsv(data?.rows, `watchdesk-${service}-${from}-to-${to}.csv`);
  }

  const dq = (fullMeta || data)?.dataQuality;
  const fullRange = data?.meta.fullDateRange;
  const availableServices =
    fullMeta?.meta.availableServices || data?.meta.availableServices || [];
  const isFiltered =
    Boolean(fullRange) &&
    (service !== 'all' ||
      debouncedQuery !== '' ||
      from !== fullRange.min ||
      to !== fullRange.max);

  const pageTitle =
    view === 'log'
      ? 'Daily log'
      : view === 'quality'
        ? 'Data quality audit'
        : data?.meta.activeService && data.meta.activeService !== 'all'
          ? data.meta.activeService
          : 'Morning overview';

  const pageSub = !data
    ? 'Loading 30 days of service telemetry…'
    : view === 'log'
      ? `${data.rows.length.toLocaleString('en-US')} verified daily records across ${shortDate(data.meta.activeRange.from)}–${shortDate(data.meta.activeRange.to)}, 2026.`
      : view === 'quality'
        ? 'Every rough edge detected in service-usage.json and exactly how Watchdesk handled it.'
        : `${
            data.meta.activeService === 'all'
              ? `${data.services.length} services`
              : `${data.meta.activeService} (${data.services[0]?.region || ''})`
          } · ${shortDate(data.meta.activeRange.from)}–${shortDate(data.meta.activeRange.to)}, 2026${
            data.meta.searchQuery ? ` · search "${data.meta.searchQuery}"` : ''
          } · ${data.dataQuality.scopedIssueCount} data note${
            data.dataQuality.scopedIssueCount === 1 ? '' : 's'
          } in range`;

  return (
    <div className="app-shell">
      <Topbar
        ref={searchRef}
        searchValue={searchInput}
        onSearchChange={setSearchInput}
        dateRange={fullRange}
        menuOpen={menuOpen}
        onToggleMenu={() => setMenuOpen((v) => !v)}
      />

      <Sidebar
        view={view}
        onChangeView={changeView}
        services={(fullMeta || data)?.services || []}
        activeService={service}
        onSelectService={handleSelectService}
        issueCount={dq?.issueCount || 0}
        reconSummary={
          dq
            ? `${dq.cleanRowCount} valid · ${dq.missingSlotCount} gap · ${dq.duplicatesRemoved} dup removed`
            : ''
        }
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
      />

      <main className="sheet" role="main">
        <div className="title-row">
          <div>
            <h1>{pageTitle}</h1>
            <p className="title-sub">{pageSub}</p>
          </div>
          <div className="title-actions">
            {view === 'log' && (
              <button className="btn" type="button" onClick={handleExportCsv}>
                Export CSV
              </button>
            )}
            {isFiltered && (
              <button className="btn ghost" type="button" onClick={resetFilters}>
                Clear filters
              </button>
            )}
          </div>
        </div>

        {view !== 'quality' && (
          <FilterBar
            preset={preset}
            from={from}
            to={to}
            service={service}
            searchQuery={debouncedQuery}
            fullRange={fullRange}
            availableServices={availableServices}
            matchedRows={data?.meta.matchedRows}
            isFiltered={isFiltered}
            onApplyPreset={applyPreset}
            onFromChange={(val) => {
              setFrom(val);
              setPreset('');
            }}
            onToChange={(val) => {
              setTo(val);
              setPreset('');
            }}
            onServiceChange={setService}
            onClearSearch={() => setSearchInput('')}
          />
        )}

        {error ? (
          <EmptyState
            title="Couldn't load usage data."
            message={error}
            actionLabel="Retry"
            onAction={retry}
          />
        ) : !data ? (
          <Skeleton />
        ) : view === 'overview' ? (
          <OverviewPage
            data={data}
            metric={metric}
            onMetricChange={setMetric}
            activeService={service}
            onSelectService={handleSelectService}
            onClearService={() => setService('all')}
            onNavigateView={changeView}
          />
        ) : view === 'log' ? (
          <DailyLogPage rows={data.rows} />
        ) : (
          <DataQualityPage
            dataQuality={(fullMeta || data).dataQuality}
            fullRows={(fullMeta || data).rows}
          />
        )}
      </main>
    </div>
  );
}
