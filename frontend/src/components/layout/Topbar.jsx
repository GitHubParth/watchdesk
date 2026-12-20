import { forwardRef } from 'react';
import { shortDate } from '../../utils/format.js';

const Topbar = forwardRef(function Topbar(
  { searchValue, onSearchChange, dateRange, menuOpen, onToggleMenu },
  searchRef
) {
  return (
    <header className="topbar" role="banner">
      <div className="topbar-left">
        <button
          className="menu-btn"
          type="button"
          aria-label="Toggle navigation"
          aria-expanded={menuOpen}
          onClick={onToggleMenu}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          >
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
        <span className="mobile-brand">Watchdesk</span>
      </div>

      <div className="topbar-search">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          ref={searchRef}
          type="search"
          value={searchValue}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search service, region, date, or status…"
          aria-label="Search usage records and services"
          autoComplete="off"
        />
        <span className="kbd-hint" aria-hidden="true">
          /
        </span>
      </div>

      <div className="topbar-right">
        <span>
          <span className="freshness-dot" />
          {dateRange ? `${shortDate(dateRange.min)}–${shortDate(dateRange.max)}, 2026` : 'Loading…'}
        </span>
      </div>
    </header>
  );
});

export default Topbar;
