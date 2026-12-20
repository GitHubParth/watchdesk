from fastapi.testclient import TestClient

from backend.main import create_app

client = TestClient(create_app())


def test_health_endpoint():
    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["services"] == 8
    assert body["reconciliationOk"] is True


def test_services_endpoint():
    res = client.get("/api/services")
    assert res.status_code == 200
    body = res.json()
    assert len(body["services"]) == 8
    assert body["dateRange"]["min"] == "2026-10-01"
    assert body["dateRange"]["max"] == "2026-10-30"


def test_overview_filtering_and_validation():
    res = client.get("/api/overview?service=search&from=2026-10-21&to=2026-10-30")
    assert res.status_code == 200
    body = res.json()
    assert body["meta"]["matchedRows"] == 10
    assert len(body["services"]) == 1
    assert body["services"][0]["service"] == "search"
    assert body["services"][0]["trend"]["status"] == "critical"

    bad = client.get("/api/overview?from=not-a-date")
    assert bad.status_code == 400

    inverted = client.get("/api/overview?from=2026-10-20&to=2026-10-10")
    assert inverted.status_code == 400

    missing = client.get("/api/unknown")
    assert missing.status_code == 404


def test_data_quality_endpoint():
    res = client.get("/api/data-quality")
    assert res.status_code == 200
    dq = res.json()
    assert dq["rawRowCount"] == 241
    assert dq["cleanRowCount"] == 239
    assert dq["reconciliationOk"] is True


def test_cors_headers_allow_local_dev_origins():
    for origin in ("http://localhost:5173", "http://localhost:5174", "http://127.0.0.1:4173"):
        res = client.get("/api/health", headers={"Origin": origin})
        assert res.status_code == 200
        assert res.headers.get("access-control-allow-origin") == origin

    preflight = client.options(
        "/api/overview",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert preflight.status_code == 200
    assert preflight.headers.get("access-control-allow-origin") == "http://localhost:5173"

    blocked = client.get("/api/health", headers={"Origin": "https://evil.example.com"})
    assert blocked.headers.get("access-control-allow-origin") is None
