from backend.services.analytics import build_dashboard_payload, filter_rows, summarize_metrics
from backend.services.cleaner import load_and_clean_data, load_data_from_file


def test_cleans_all_rough_edges_and_reconciles():
    ds = load_data_from_file()
    dq = ds["dataQuality"]

    assert dq["rawRowCount"] == 241
    assert len(ds["services"]) == 8, "must not invent a 9th Payments-API service"
    assert dq["duplicatesRemoved"] == 1
    assert dq["quarantinedCount"] == 1
    assert dq["cleanRowCount"] == 239
    assert dq["missingSlotCount"] == 1
    assert dq["invalidCostCount"] == 1
    assert dq["missingLatencyCount"] == 2
    assert dq["outOfOrderCount"] == 1
    assert dq["reconciliationOk"] is True

    # Sorted chronologically by (date, service)
    keys = [(r["date"], r["service"]) for r in ds["rows"]]
    assert keys == sorted(keys)

    # Casing collision did not corrupt payments-api on Oct 19
    pay_oct19 = [r for r in ds["rows"] if r["date"] == "2026-10-19" and r["service"] == "payments-api"]
    assert len(pay_oct19) == 1
    assert pay_oct19[0]["requests"] == 95398
    assert pay_oct19[0]["p95_ms"] == 183

    # Quarantined row gives factual match toward web-gateway without silently reassigning
    quar = dq["quarantinedRows"][0]
    assert quar["record"]["service"] == "Payments-API"
    assert quar["suspectedService"] == "web-gateway"

    # Negative cost excluded and raw value preserved
    search_oct9 = next(r for r in ds["rows"] if r["date"] == "2026-10-09" and r["service"] == "search")
    assert search_oct9["cost_usd"] is None
    assert search_oct9["raw_cost_usd"] == -130.28
    assert "negative_cost" in search_oct9["flags"]

    # Null p95_ms preserved as None
    media_oct5 = next(r for r in ds["rows"] if r["date"] == "2026-10-05" and r["service"] == "media-resize")
    auth_oct15 = next(r for r in ds["rows"] if r["date"] == "2026-10-15" and r["service"] == "auth-api")
    assert media_oct5["p95_ms"] is None
    assert auth_oct15["p95_ms"] is None


def test_summarize_metrics_excludes_nulls_and_avoids_float_drift():
    rows = [
        {"date": "2026-10-01", "requests": 1000, "errors": 10, "p95_ms": 100, "cost_usd": 21.68},
        {"date": "2026-10-02", "requests": 1000, "errors": 20, "p95_ms": None, "cost_usd": 8.34},
        {"date": "2026-10-03", "requests": 2000, "errors": 10, "p95_ms": 200, "cost_usd": None},
    ]
    s = summarize_metrics(rows)
    assert s["requests"] == 4000
    assert s["errors"] == 40
    assert s["errorRate"] == 1.0
    assert s["avgP95"] == 150.0
    assert s["p95Samples"] == 2
    assert s["costUsd"] == 30.02
    assert s["costSamples"] == 2
    assert s["costPer1k"] == 15.01


def test_synthetic_edge_cases():
    raw = [
        {"date": "2026-10-02", "service": "alpha", "region": "us-east-1", "requests": 100, "errors": 2, "p95_ms": 50, "cost_usd": 10},
        {"date": "2026-10-01", "service": "alpha", "region": "us-east-1", "requests": 100, "errors": 1, "p95_ms": None, "cost_usd": -5},
        {"date": "2026-10-01", "service": "alpha", "region": "us-east-1", "requests": 100, "errors": 1, "p95_ms": None, "cost_usd": -5},
    ]
    ds = load_and_clean_data(raw)
    assert ds["dataQuality"]["duplicatesRemoved"] == 1
    assert ds["dataQuality"]["outOfOrderCount"] == 1
    assert ds["dataQuality"]["invalidCostCount"] == 1
    assert ds["dataQuality"]["missingLatencyCount"] == 1
    assert ds["rows"][0]["date"] == "2026-10-01"
    assert ds["rows"][0]["cost_usd"] is None
    assert ds["rows"][0]["p95_ms"] is None


def test_regression_detection_and_search_filter():
    ds = load_data_from_file()
    payload = build_dashboard_payload(ds)

    search = next(s for s in payload["services"] if s["service"] == "search")
    assert search["trend"]["status"] == "critical"
    assert search["trend"]["onsetDate"] == "2026-10-21"
    assert any(i["service"] == "search" and i["severity"] == "critical" for i in payload["insights"])

    for stable in ("auth-api", "payments-api", "notifications", "web-gateway", "ledger"):
        svc = next(s for s in payload["services"] if s["service"] == stable)
        assert svc["trend"]["status"] == "stable"

    filtered = filter_rows(ds, date_from="2026-10-25", date_to="2026-10-30", q="eu-west-1")
    assert len(filtered["rows"]) == 6
    assert all(r["service"] == "reports" for r in filtered["rows"])
