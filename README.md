# Watchdesk — Morning Operations Console

A **Python (FastAPI) + React (Vite)** operations dashboard built for an operations lead with **30 days of telemetry across 8 services and 10 minutes each morning**.

## Run & Test (one command)

```bash
python run.py
```

`run.py` automatically switches into `.venv` if launched with system Python, builds the React frontend with Vite into `frontend/dist/` on first run, falls back cleanly if port `8000` is busy, and starts FastAPI serving both the API and the dashboard:

- **Dashboard:** `http://localhost:8000`
- **API docs (Swagger):** `http://localhost:8000/docs`

### Development mode (Vite hot reload)

```bash
# Terminal 1 — FastAPI backend
.\.venv\Scripts\uvicorn backend.main:app --reload --port 8000

# Terminal 2 — Vite dev server
cd frontend && npm run dev
```

Configure the frontend API URL via `VITE_API_BASE_URL` (see `frontend/.env.example`, defaults to `http://localhost:8000`). Override allowed CORS origins in production with `CORS_ORIGINS` (comma-separated).

### Tests

```bash
.\.venv\Scripts\pytest -v
```

## Architecture

### Backend — Layered FastAPI (`backend/`)

```text
backend/
├── main.py                      # App factory, CORS middleware, route registration, SPA serving
├── core/
│   └── config.py                # Centralized Settings (paths, host/port, CORS env config)
├── schemas/
│   └── telemetry.py             # Pydantic v2 API response models
├── repositories/
│   └── usage_repository.py      # Data access layer (caches cleaned dataset; swappable for SQL)
├── services/
│   ├── cleaner.py               # Pure validation, deduplication, quarantine, audit ledger
│   └── analytics.py             # Filtering, integer-cent metrics, baselines, regression detector
└── api/
    └── routes/
        ├── health.py            # GET /api/health
        └── telemetry.py         # GET /api/services, /api/overview, /api/data-quality
```

### Frontend — Feature-Oriented React + Vite (`frontend/src/`)

```text
frontend/src/
├── main.jsx                     # Mounts App and loads ordered stylesheets
├── App.jsx                      # Thin layout & routing shell
├── config/env.js                # API base URL, date defaults, presets, page size
├── styles/                      # tokens.css · base.css · layout.css · components.css
├── api/                         # client.js (HTTP wrapper) · telemetryApi.js
├── hooks/                       # usePathnameRoute · useDebounce · useOverviewData (AbortController)
├── utils/                       # format.js · csv.js
├── components/
│   ├── ui/                      # StatusPill · EmptyState · Skeleton
│   ├── layout/                  # Sidebar · Topbar · FilterBar
│   └── charts/                  # LineChart · HealthStrip
└── features/
    ├── overview/                # OverviewPage · AlertBanner · ServiceContextStrip · KpiStrip · ServicesTable · TriagePanel · DataHygieneCard
    ├── log/                     # DailyLogPage (sortable, paginated, CSV export)
    └── quality/                 # DataQualityPage · CollisionCaseStudy
```

## Rough edges handled in `service-usage.json`

The source file is never mutated. Every anomaly is handled in [`backend/services/cleaner.py`](backend/services/cleaner.py) and exposed via `/api/data-quality`:

| Rough edge | Example | Handling |
| --- | --- | --- |
| **Exact duplicate row** | `2026-10-12`, `payments-api` | Dropped so `92,895` req, `280` errors, and `$92.04` aren't double-counted. |
| **Casing collision** | `2026-10-19`, `"Payments-API"` (`588,035` req, `46 ms`, `$147.03`) | Quarantined instead of merging into `payments-api` or inventing a 9th service. Leaves `web-gateway` honestly gapped on Oct 19 with a profile-match hint. |
| **Negative cost** | `2026-10-09`, `search`, `-$130.28` | Excluded from spend (`cost_usd: None`, raw preserved) rather than flipping the sign. |
| **Missing latency** | `2026-10-05` `media-resize`, `2026-10-15` `auth-api` | Preserved as `None`, displayed as `—`, excluded from averages and chart segments. |
| **Out-of-order row** | `2026-10-25`, `ledger` inside `2026-10-26` | Sorted chronologically by `(date, service)` on ingest. |

**Reconciliation:** `241 raw − 1 duplicate − 1 quarantined = 239 verified rows` (+ `1 missing web-gateway slot` = `240 expected`).

## One thing I'd change

Persist operator triage decisions in a small database (SQLite/Postgres) by replacing only `backend/repositories/usage_repository.py`, so an operations lead can confirm reassigning row 153 (`"Payments-API"`) to `web-gateway`, classify `search` Oct 9 `-$130.28` as a billing credit vs sign-flip error, and retain an acknowledgment log across mornings.
