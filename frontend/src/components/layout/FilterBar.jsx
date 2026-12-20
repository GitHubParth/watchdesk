import { DATE_PRESETS } from '../../config/env.js';
import { shortDate } from '../../utils/format.js';

export default function FilterBar({
  preset,
  from,
  to,
  service,
  searchQuery,
  fullRange,
  availableServices,
  matchedRows,
  isFiltered,
  onApplyPreset,
  onFromChange,
  onToChange,
  onServiceChange,
  onClearSearch,
}) {
  return (
    <>
      <div className="filter-bar" role="region" aria-label="Filters">
        <div className="segmented" role="group" aria-label="Date range presets">
          {DATE_PRESETS.map((days) => (
            <button
              key={days}
              type="button"
              aria-pressed={preset === String(days)}
              onClick={() => onApplyPreset(days)}
            >
              {days}d
            </button>
          ))}
        </div>

        <div className="date-group">
          <input
            type="date"
            aria-label="Start date"
            min={fullRange?.min}
            max={fullRange?.max}
            value={from}
            onChange={(e) => {
              if (e.target.value && e.target.value <= to) onFromChange(e.target.value);
            }}
          />
          <span className="date-sep">to</span>
          <input
            type="date"
            aria-label="End date"
            min={fullRange?.min}
            max={fullRange?.max}
            value={to}
            onChange={(e) => {
              if (e.target.value && e.target.value >= from) onToChange(e.target.value);
            }}
          />
        </div>

        <select
          className="select-control"
          aria-label="Filter by service"
          value={service}
          onChange={(e) => onServiceChange(e.target.value)}
        >
          <option value="all">All services</option>
          {availableServices.map((svc) => (
            <option key={svc} value={svc}>
              {svc}
            </option>
          ))}
        </select>

        <span className="filter-spacer" />
        {matchedRows != null && (
          <span className="panel-meta num">{matchedRows.toLocaleString('en-US')} records</span>
        )}
      </div>

      {isFiltered && (
        <div className="active-chips" role="region" aria-label="Active filters">
          {service !== 'all' && (
            <button type="button" className="filter-chip" onClick={() => onServiceChange('all')}>
              Service: <strong className="mono">{service}</strong> <span aria-hidden="true">×</span>
            </button>
          )}
          {fullRange && (from !== fullRange.min || to !== fullRange.max) && (
            <button type="button" className="filter-chip" onClick={() => onApplyPreset(30)}>
              Range:{' '}
              <strong>
                {shortDate(from)}–{shortDate(to)}
              </strong>{' '}
              <span aria-hidden="true">×</span>
            </button>
          )}
          {searchQuery && (
            <button type="button" className="filter-chip" onClick={onClearSearch}>
              Search: <strong>"{searchQuery}"</strong> <span aria-hidden="true">×</span>
            </button>
          )}
        </div>
      )}
    </>
  );
}
