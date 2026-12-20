"""Filtering, KPI aggregation, period comparison, and automatic regression detection."""

from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timezone
from statistics import median
from typing import Any

MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def short_date(iso: str | None) -> str:
    if not iso:
        return ""
    _, m, d = iso.split("-")
    return f"{MONTHS[int(m) - 1]} {int(d)}"


def _format_span(a: str, b: str) -> str:
    if not a or not b:
        return ""
    if a == b:
        return short_date(a)
    ya, ma, da = a.split("-")
    yb, mb, db = b.split("-")
    if ya == yb and ma == mb:
        return f"{MONTHS[int(ma) - 1]} {int(da)}–{int(db)}"
    return f"{short_date(a)}–{short_date(b)}"


def _fmt_ratio(r: float | None) -> str:
    if r is None or r <= 0:
        return "—"
    return f"{r:.1f}×"


def _group_by(rows: list[dict[str, Any]], key: str) -> dict[str, list[dict[str, Any]]]:
    grouped: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for row in rows:
        grouped[row[key]].append(row)
    return grouped


def summarize_metrics(rows: list[dict[str, Any]]) -> dict[str, Any]:
    requests = 0
    errors = 0
    p95_sum = 0.0
    p95_count = 0
    cost_cents = 0
    cost_count = 0
    cost_req_denom = 0
    dates: set[str] = set()

    for r in rows:
        if r["requests"] is not None:
            requests += r["requests"]
        if r["errors"] is not None:
            errors += r["errors"]
        if r["p95_ms"] is not None:
            p95_sum += r["p95_ms"]
            p95_count += 1
        if r["cost_usd"] is not None:
            # Sum integer cents so displayed totals match rounded row figures
            cost_cents += round(r["cost_usd"] * 100)
            cost_count += 1
            if r["requests"] is not None:
                cost_req_denom += r["requests"]
        dates.add(r["date"])

    days = len(dates)
    cost_usd = round(cost_cents / 100, 2) if cost_count > 0 else None
    error_rate = round((errors / requests) * 100, 3) if requests > 0 else None
    avg_p95 = round(p95_sum / p95_count, 1) if p95_count > 0 else None
    cost_per_1k = (
        round(cost_usd / (cost_req_denom / 1000), 3)
        if cost_usd is not None and cost_req_denom > 0
        else None
    )

    return {
        "rowCount": len(rows),
        "days": days,
        "requests": requests,
        "requestsPerDay": round(requests / days) if days > 0 else 0,
        "errors": errors,
        "errorRate": error_rate,
        "avgP95": avg_p95,
        "p95Samples": p95_count,
        "costUsd": cost_usd,
        "costSamples": cost_count,
        "costPer1k": cost_per_1k,
    }


def compute_service_trend(rows: list[dict[str, Any]]) -> dict[str, Any]:
    sorted_rows = sorted(rows, key=lambda r: r["date"])
    n = len(sorted_rows)
    if n < 4:
        return {
            "status": "stable",
            "errorRatio": 1.0,
            "latencyRatio": 1.0,
            "latestErrorRatio": 1.0,
            "latestLatencyRatio": 1.0,
            "onsetDate": None,
            "streakDays": 0,
            "baselineErrRate": None,
            "refErrRate": None,
            "latestErrRate": None,
            "baselineP95": None,
            "refP95": None,
            "latestP95": None,
            "latestDate": sorted_rows[-1]["date"] if sorted_rows else None,
            "latestErrors": None,
            "latestRequests": None,
            "summary": "Insufficient history in range for trend detection.",
        }

    recent_count = max(2, min(7, n // 3))
    baseline_slice = sorted_rows[: n - recent_count]
    recent_slice = sorted_rows[n - recent_count :]
    base_sum = summarize_metrics(baseline_slice)
    rec_sum = summarize_metrics(recent_slice)
    latest = sorted_rows[-1]

    err_ratio = (
        rec_sum["errorRate"] / base_sum["errorRate"]
        if base_sum["errorRate"] and base_sum["errorRate"] > 0 and rec_sum["errorRate"] is not None
        else 1.0
    )
    lat_ratio = (
        rec_sum["avgP95"] / base_sum["avgP95"]
        if base_sum["avgP95"] and base_sum["avgP95"] > 0 and rec_sum["avgP95"] is not None
        else 1.0
    )

    early_ref = sorted_rows[: max(5, int(n * 0.5))]
    ref_err_vals = [r["error_rate"] for r in early_ref if r["error_rate"] is not None]
    ref_p95_vals = [r["p95_ms"] for r in early_ref if r["p95_ms"] is not None]
    base_err_vals = [r["error_rate"] for r in baseline_slice if r["error_rate"] is not None]
    base_p95_vals = [r["p95_ms"] for r in baseline_slice if r["p95_ms"] is not None]

    ref_med_err = median(ref_err_vals) if ref_err_vals else None
    ref_med_p95 = median(ref_p95_vals) if ref_p95_vals else None
    base_med_err = median(base_err_vals) if base_err_vals else None
    base_med_p95 = median(base_p95_vals) if base_p95_vals else None

    onset_date: str | None = None
    streak_days = 0
    for r in sorted_rows:
        err_high = ref_med_err is not None and r["error_rate"] is not None and r["error_rate"] >= ref_med_err * 1.45
        lat_high = ref_med_p95 is not None and r["p95_ms"] is not None and r["p95_ms"] >= ref_med_p95 * 1.25
        if err_high or lat_high:
            if onset_date is None:
                onset_date = r["date"]
            streak_days += 1
        else:
            onset_date = None
            streak_days = 0

    latest_err_ratio = (
        latest["error_rate"] / ref_med_err
        if ref_med_err and latest["error_rate"] is not None
        else 1.0
    )
    latest_lat_ratio = (
        latest["p95_ms"] / ref_med_p95
        if ref_med_p95 and latest["p95_ms"] is not None
        else 1.0
    )

    is_critical = (
        (err_ratio >= 1.8 and (rec_sum["errorRate"] or 0) >= 1.0)
        or (lat_ratio >= 1.8 and (rec_sum["avgP95"] or 0) >= 500)
        or (streak_days >= 4 and (latest_err_ratio >= 2.5 or latest_lat_ratio >= 2.5))
    )
    is_watch = not is_critical and (
        (err_ratio >= 1.35 and (rec_sum["errorRate"] or 0) >= 0.7)
        or (lat_ratio >= 1.3 and (rec_sum["avgP95"] or 0) >= 400)
        or streak_days >= 3
    )
    status = "critical" if is_critical else "watch" if is_watch else "stable"

    summary = "Within baseline across the selected window."
    if is_critical and onset_date:
        summary = (
            f"Sustained regression since {short_date(onset_date)} ({streak_days}d streak): "
            f"errors {_fmt_ratio(latest_err_ratio)} and p95 {_fmt_ratio(latest_lat_ratio)} vs early baseline."
        )
    elif is_watch and onset_date:
        summary = f"Elevated since {short_date(onset_date)} ({streak_days}d): errors {_fmt_ratio(err_ratio)} vs earlier period."

    return {
        "status": status,
        "errorRatio": round(err_ratio, 2),
        "latencyRatio": round(lat_ratio, 2),
        "latestErrorRatio": round(latest_err_ratio, 2),
        "latestLatencyRatio": round(latest_lat_ratio, 2),
        "onsetDate": onset_date,
        "streakDays": streak_days,
        "baselineErrRate": round(base_med_err * 100, 2) if base_med_err is not None else None,
        "refErrRate": round(ref_med_err * 100, 2) if ref_med_err is not None else None,
        "latestErrRate": round(latest["error_rate"] * 100, 2) if latest["error_rate"] is not None else None,
        "baselineP95": round(base_med_p95) if base_med_p95 is not None else None,
        "refP95": round(ref_med_p95) if ref_med_p95 is not None else None,
        "latestP95": latest["p95_ms"],
        "latestDate": latest["date"],
        "latestErrors": latest["errors"],
        "latestRequests": latest["requests"],
        "summary": summary,
    }


def _service_quick_tags(rows: list[dict[str, Any]]) -> dict[str, list[str]]:
    by_svc = _group_by(rows, "service")
    tags: dict[str, list[str]] = {}
    for svc, items in by_svc.items():
        trend = compute_service_trend(items)
        t = (
            ["critical", "degrading", "worsening", "alert", "regression", "outage"]
            if trend["status"] == "critical"
            else ["watch", "warning", "slow", "expensive", "elevated"]
            if trend["status"] == "watch"
            else ["healthy", "stable", "ok"]
        )
        if any(r["flags"] for r in items):
            t.extend(["flagged", "gap", "missing", "anomaly"])
        tags[svc] = t
    return tags


def filter_rows(
    dataset: dict[str, Any],
    service: str = "all",
    date_from: str | None = None,
    date_to: str | None = None,
    q: str = "",
) -> dict[str, Any]:
    norm_svc = service.strip().lower() if service and service.lower() != "all" else None
    query = (q or "").strip().lower()
    min_date = date_from or dataset["dateRange"]["min"]
    max_date = date_to or dataset["dateRange"]["max"]

    date_filtered = [
        r for r in dataset["rows"]
        if (not min_date or r["date"] >= min_date) and (not max_date or r["date"] <= max_date)
    ]
    tags = _service_quick_tags(date_filtered)

    matched: list[dict[str, Any]] = []
    for r in date_filtered:
        if norm_svc and r["service"].lower() != norm_svc:
            continue
        if query:
            haystack = " ".join([r["service"], r["region"], r["date"], *r["flags"], *tags.get(r["service"], [])]).lower()
            if query not in haystack:
                continue
        matched.append(r)

    matched_issues = []
    for iss in dataset["dataQuality"]["issues"]:
        if min_date and iss["date"] < min_date:
            continue
        if max_date and iss["date"] > max_date:
            continue
        if norm_svc:
            suspected = (iss.get("suspectedService") or "").lower()
            if iss["service"].lower() != norm_svc and suspected != norm_svc:
                continue
        if query:
            text = f'{iss["service"]} {iss.get("suspectedService") or ""} {iss["date"]} {iss["type"]} {iss["summary"]} {iss["severity"]}'.lower()
            if query not in text:
                continue
        matched_issues.append(iss)

    return {"rows": matched, "range": {"from": min_date, "to": max_date}, "matchedIssues": matched_issues}


def compute_comparison(
    dataset: dict[str, Any],
    filtered_rows: list[dict[str, Any]],
    service: str,
    q: str,
) -> dict[str, Any] | None:
    all_dates = sorted({r["date"] for r in filtered_rows})
    if not all_dates:
        return None
    end_date = all_dates[-1]
    full_dates = dataset["dates"]

    if len(all_dates) >= 14:
        cur_dates = set(all_dates[-7:])
        prev_dates = set(all_dates[-14:-7])
        return {
            "currentLabel": _format_span(all_dates[-7], end_date),
            "baselineLabel": _format_span(all_dates[-14], all_dates[-8]),
            "current": summarize_metrics([r for r in filtered_rows if r["date"] in cur_dates]),
            "baseline": summarize_metrics([r for r in filtered_rows if r["date"] in prev_dates]),
        }

    length = len(all_dates)
    start_idx = full_dates.index(all_dates[0]) if all_dates[0] in full_dates else -1
    if start_idx >= length:
        prev_start, prev_end = full_dates[start_idx - length], full_dates[start_idx - 1]
        prev_filtered = filter_rows(dataset, service=service, date_from=prev_start, date_to=prev_end, q=q)
        return {
            "currentLabel": _format_span(all_dates[0], end_date),
            "baselineLabel": _format_span(prev_start, prev_end),
            "current": summarize_metrics(filtered_rows),
            "baseline": summarize_metrics(prev_filtered["rows"]),
        }

    if length >= 2:
        mid = length // 2
        prev_dates = set(all_dates[:mid])
        cur_dates = set(all_dates[mid:])
        return {
            "currentLabel": _format_span(all_dates[mid], end_date),
            "baselineLabel": _format_span(all_dates[0], all_dates[mid - 1]),
            "current": summarize_metrics([r for r in filtered_rows if r["date"] in cur_dates]),
            "baseline": summarize_metrics([r for r in filtered_rows if r["date"] in prev_dates]),
        }
    return None


def _build_insights(
    service_summaries: list[dict[str, Any]],
    matched_issues: list[dict[str, Any]],
    dates_in_range: list[str],
) -> list[dict[str, Any]]:
    insights: list[dict[str, Any]] = []

    for s in service_summaries:
        trend = s["trend"]
        if trend["status"] == "critical":
            latest_err = f'{trend["latestErrors"]:,}' if trend["latestErrors"] is not None else "—"
            latest_p95 = f'{trend["latestP95"]:,}' if trend["latestP95"] is not None else "—"
            onset_part = f'Since {short_date(trend["onsetDate"])} ({trend["streakDays"]} consecutive days), ' if trend["onsetDate"] else ""
            insights.append(
                {
                    "id": f'reg-{s["service"]}',
                    "severity": "critical",
                    "kind": "regression",
                    "service": s["service"],
                    "region": s["region"],
                    "onsetDate": trend["onsetDate"],
                    "headline": f'{s["service"]} ({s["region"]}) is actively degrading',
                    "detail": (
                        f"{onset_part}error rate rose {_fmt_ratio(trend['latestErrorRatio'])} from "
                        f"{trend['refErrRate'] if trend['refErrRate'] is not None else '—'}% baseline to "
                        f"{trend['latestErrRate'] if trend['latestErrRate'] is not None else '—'}% "
                        f"({latest_err} failed req on {short_date(trend['latestDate'])}). "
                        f"P95 latency jumped {_fmt_ratio(trend['latestLatencyRatio'])} to {latest_p95} ms."
                    ),
                    "actionLabel": f'Inspect {s["service"]}',
                    "actionService": s["service"],
                }
            )
        elif trend["status"] == "watch":
            insights.append(
                {
                    "id": f'watch-{s["service"]}',
                    "severity": "warning",
                    "kind": "trend",
                    "service": s["service"],
                    "region": s["region"],
                    "onsetDate": trend["onsetDate"],
                    "headline": f'{s["service"]} ({s["region"]}) shows rising error or latency drift',
                    "detail": trend["summary"],
                    "actionLabel": f'Inspect {s["service"]}',
                    "actionService": s["service"],
                }
            )

    if len(service_summaries) >= 3:
        valid_costs = [s for s in service_summaries if s["costPer1k"] is not None and s["requests"] > 0]
        fleet_cost = sum(s["costUsd"] for s in valid_costs)
        fleet_req = sum(s["requests"] for s in valid_costs)
        fleet_avg = fleet_cost / (fleet_req / 1000) if fleet_req > 0 else 0
        if valid_costs and fleet_avg > 0:
            outlier = max(valid_costs, key=lambda s: s["costPer1k"])
            if outlier["costPer1k"] >= fleet_avg * 4:
                avg_p95_txt = round(outlier["avgP95"]) if outlier["avgP95"] is not None else "—"
                insights.append(
                    {
                        "id": f'cost-{outlier["service"]}',
                        "severity": "info",
                        "kind": "efficiency",
                        "service": outlier["service"],
                        "region": outlier["region"],
                        "headline": f'{outlier["service"]} costs ${outlier["costPer1k"]:.2f} per 1k requests ({outlier["costPer1k"] / fleet_avg:.1f}× fleet avg)',
                        "detail": (
                            f'Stable trend, but persistently expensive and slow (avg p95 {avg_p95_txt} ms '
                            f'on {outlier["requests"]:,} requests). Good candidate for caching or async '
                            f'batching once active incidents are resolved.'
                        ),
                        "actionLabel": f'Review {outlier["service"]}',
                        "actionService": outlier["service"],
                    }
                )

    if matched_issues and dates_in_range:
        quar = sum(1 for i in matched_issues if i["type"] == "mislabeled_service")
        neg = sum(1 for i in matched_issues if i["type"] == "negative_cost")
        null_lat = sum(1 for i in matched_issues if i["type"] == "missing_latency")
        parts = []
        if quar:
            parts.append(f"{quar} quarantined casing collision")
        if neg:
            parts.append(f"{neg} negative cost excluded")
        if null_lat:
            parts.append(f'{null_lat} missing p95 reading{"s" if null_lat > 1 else ""}')
        if parts:
            insights.append(
                {
                    "id": "dq-caveat",
                    "severity": "notice",
                    "kind": "data_quality",
                    "headline": "Data hygiene handled in this window",
                    "detail": f'{" · ".join(parts)}. Aggregates exclude unverified values rather than silently coercing them.',
                    "actionLabel": "Open data quality",
                    "actionView": "quality",
                }
            )

    return insights


def build_dashboard_payload(
    dataset: dict[str, Any],
    service: str = "all",
    date_from: str | None = None,
    date_to: str | None = None,
    q: str = "",
) -> dict[str, Any]:
    filtered = filter_rows(dataset, service=service, date_from=date_from, date_to=date_to, q=q)
    filtered_rows = filtered["rows"]
    active_range = filtered["range"]
    matched_issues = filtered["matchedIssues"]
    active_service = service if service and service.lower() != "all" else "all"

    kpis = summarize_metrics(filtered_rows)
    comparison = compute_comparison(dataset, filtered_rows, active_service, q)

    end_bound = active_range["to"] or dataset["dateRange"]["max"]
    full_by_svc = _group_by([r for r in dataset["rows"] if r["date"] <= end_bound], "service")
    filtered_by_svc = _group_by(filtered_rows, "service")

    total_errors = sum(r["errors"] for r in filtered_rows if r["errors"] is not None)
    service_summaries: list[dict[str, Any]] = []

    for svc, items in filtered_by_svc.items():
        summary = summarize_metrics(items)
        trend = compute_service_trend(full_by_svc.get(svc, items))
        region = items[0]["region"] if items else "unknown"
        gap_dates = [
            m["date"]
            for m in dataset["dataQuality"]["missingSlots"]
            if m["service"] == svc and active_range["from"] <= m["date"] <= active_range["to"]
        ]
        flagged_cells = sum(1 for r in items if "missing_p95" in r["flags"] or "negative_cost" in r["flags"])
        service_summaries.append(
            {
                "service": svc,
                "region": region,
                **summary,
                "errorSharePct": round((summary["errors"] / total_errors) * 100, 1) if total_errors > 0 else 0.0,
                "flaggedCells": flagged_cells + len(gap_dates),
                "missingDates": gap_dates,
                "trend": trend,
            }
        )

    status_rank = {"critical": 0, "watch": 1, "stable": 2}
    service_summaries.sort(
        key=lambda s: (status_rank.get(s["trend"]["status"], 2), -(s["errorRate"] or 0), -s["requests"])
    )

    dates_in_range = [d for d in dataset["dates"] if active_range["from"] <= d <= active_range["to"]]
    by_date = _group_by(filtered_rows, "date")

    time_series = []
    for d in dates_in_range:
        day_rows = by_date.get(d, [])
        s = summarize_metrics(day_rows)
        has_gap = any(
            m["date"] == d and (active_service == "all" or m["service"] == active_service)
            for m in dataset["dataQuality"]["missingSlots"]
        )
        time_series.append(
            {
                "date": d,
                "requests": s["requests"] if day_rows else None,
                "errors": s["errors"] if day_rows else None,
                "errorRate": s["errorRate"],
                "avgP95": s["avgP95"],
                "costUsd": s["costUsd"],
                "rowCount": len(day_rows),
                "hasFlag": any(bool(r["flags"]) for r in day_rows) or has_gap,
            }
        )

    health_matrix = []
    for svc_sum in service_summaries:
        svc = svc_sum["service"]
        day_map = {r["date"]: r for r in filtered_by_svc.get(svc, [])}
        ref_err = svc_sum["trend"]["refErrRate"] / 100 if svc_sum["trend"]["refErrRate"] is not None else None
        ref_p95 = svc_sum["trend"]["refP95"]
        cells = []
        for d in dates_in_range:
            r = day_map.get(d)
            if not r:
                cells.append(
                    {
                        "date": d,
                        "state": "missing",
                        "hasDataIssue": False,
                        "flags": [],
                        "errorRate": None,
                        "p95_ms": None,
                        "cost_usd": None,
                        "requests": None,
                        "errors": None,
                    }
                )
                continue
            err_ratio = r["error_rate"] / ref_err if ref_err and r["error_rate"] is not None else 1.0
            lat_ratio = r["p95_ms"] / ref_p95 if ref_p95 and r["p95_ms"] is not None else 1.0
            # Require both relative jump AND absolute floor to prevent alert fatigue
            err_crit = (err_ratio >= 3.0 and (r["error_rate"] or 0) >= 0.018) or (r["error_rate"] is not None and r["error_rate"] >= 0.025)
            lat_crit = lat_ratio >= 2.8 and (r["p95_ms"] or 0) >= 750
            err_elev = err_ratio >= 2.0 and (r["error_rate"] or 0) >= 0.012
            lat_elev = lat_ratio >= 1.8 and (r["p95_ms"] or 0) >= 500
            err_watch = err_ratio >= 1.5 and (r["error_rate"] or 0) >= 0.008
            lat_watch = lat_ratio >= 1.35 and (r["p95_ms"] or 0) >= 350
            state = "critical" if (err_crit or lat_crit) else "elevated" if (err_elev or lat_elev) else "watch" if (err_watch or lat_watch) else "ok"
            cells.append(
                {
                    "date": d,
                    "state": state,
                    "hasDataIssue": bool(r["flags"]),
                    "flags": r["flags"],
                    "errorRate": round(r["error_rate"] * 100, 2) if r["error_rate"] is not None else None,
                    "p95_ms": r["p95_ms"],
                    "cost_usd": r["cost_usd"],
                    "requests": r["requests"],
                    "errors": r["errors"],
                }
            )
        health_matrix.append(
            {
                "service": svc,
                "region": svc_sum["region"],
                "status": svc_sum["trend"]["status"],
                "latestErrRate": svc_sum["trend"]["latestErrRate"],
                "cells": cells,
            }
        )

    insights = _build_insights(service_summaries, matched_issues, dates_in_range)

    latest_date = dates_in_range[-1] if dates_in_range else None
    latest_rows = by_date.get(latest_date, []) if latest_date else []
    latest_total_err = sum(r["errors"] or 0 for r in latest_rows)
    top_err_row = max(latest_rows, key=lambda r: r["errors"] or 0) if latest_rows else None
    concentration = (
        {
            "date": latest_date,
            "service": top_err_row["service"],
            "errors": top_err_row["errors"],
            "totalErrors": latest_total_err,
            "sharePct": round((top_err_row["errors"] / latest_total_err) * 100, 1),
        }
        if top_err_row and latest_total_err > 0
        else None
    )

    return {
        "meta": {
            "totalServices": len(dataset["services"]),
            "availableServices": dataset["services"],
            "fullDateRange": dataset["dateRange"],
            "activeRange": active_range,
            "activeService": active_service,
            "searchQuery": q or "",
            "matchedRows": len(filtered_rows),
            "latestErrorConcentration": concentration,
            "generatedAt": datetime.now(timezone.utc).isoformat(),
        },
        "kpis": kpis,
        "comparison": comparison,
        "insights": insights,
        "services": service_summaries,
        "timeSeries": time_series,
        "healthMatrix": health_matrix,
        "dates": dates_in_range,
        "dataQuality": {
            **dataset["dataQuality"],
            "scopedIssueCount": len(matched_issues),
            "scopedIssues": matched_issues,
        },
        "rows": filtered_rows,
    }
