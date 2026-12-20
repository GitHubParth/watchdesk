"""Ingestion, validation, deduplication, quarantine, and audit report for service-usage.json."""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

from backend.core.config import settings

DEFAULT_DATA_PATH = settings.data_file


def _is_valid_number(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def _format_signed_usd(value: float) -> str:
    if value < 0:
        return f"-${abs(value):.2f}"
    return f"${value:.2f}"


def _find_closest_service_match(
    record: dict[str, Any],
    profiles: dict[str, dict[str, Any]],
    exclude_service: str,
) -> str | None:
    best_service: str | None = None
    best_score = float("inf")
    req = record.get("requests")
    p95 = record.get("p95_ms")
    region = record.get("region")

    for svc, prof in profiles.items():
        if svc == exclude_service or prof["count"] == 0:
            continue
        if region and prof["region"] and region != prof["region"]:
            continue
        avg_req = prof["req_sum"] / prof["count"]
        avg_p95 = (prof["p95_sum"] / prof["p95_n"]) if prof["p95_n"] else None
        req_dist = abs(req - avg_req) / avg_req if _is_valid_number(req) and avg_req > 0 else 1.0
        p95_dist = (
            abs(p95 - avg_p95) / avg_p95
            if _is_valid_number(p95) and avg_p95 and avg_p95 > 0
            else 0.5
        )
        score = req_dist + p95_dist
        if score < best_score and score < 0.6:
            best_score = score
            best_service = svc
    return best_service


def load_and_clean_data(raw_records: list[dict[str, Any]]) -> dict[str, Any]:
    """Clean raw telemetry records without mutating source data.

    Handles:
      1. Out-of-order rows -> sorted chronologically by (date, service).
      2. Exact duplicate rows -> deduplicated (first occurrence kept).
      3. Casing-mismatch / mislabeled row collision (e.g. "Payments-API" on a date
         where "payments-api" already exists) -> quarantined out of aggregates with
         a factual profile-match hint rather than blindly merging or inventing a 9th service.
      4. Negative cost_usd -> excluded from spend (set to None, raw value preserved).
      5. Missing p95_ms -> preserved as None so latency averages exclude missing samples.
      6. Missing (date, service) slots -> detected against the full expected grid.
    """
    if not isinstance(raw_records, list):
        raise ValueError("service-usage.json must contain a JSON array of records")

    issues: list[dict[str, Any]] = []
    canonical_counts: dict[str, int] = {}
    raw_date_set: set[str] = set()

    # Pass 1: track canonical casing frequencies and out-of-order positions
    out_of_order_count = 0
    prev_date = ""
    for idx, rec in enumerate(raw_records):
        row_num = idx + 1
        rec_date = rec.get("date")
        rec_service = rec.get("service")
        if isinstance(rec_date, str):
            raw_date_set.add(rec_date)
            if prev_date and rec_date < prev_date:
                out_of_order_count += 1
                issues.append(
                    {
                        "id": f"ooo-{row_num}",
                        "type": "out_of_order",
                        "severity": "info",
                        "date": rec_date,
                        "service": rec_service,
                        "rowNumber": row_num,
                        "summary": f"Row {row_num} ({rec_date}, {rec_service}) appeared after {prev_date}",
                        "treatment": "Sorted chronologically by date and service on ingest.",
                        "rawValue": f"appeared after {prev_date}",
                    }
                )
            prev_date = rec_date
        if isinstance(rec_service, str):
            canonical_counts[rec_service] = canonical_counts.get(rec_service, 0) + 1

    # Most frequent exact spelling per lowercase slug defines canonical service names
    lower_to_canonical: dict[str, tuple[str, int]] = {}
    for svc, count in canonical_counts.items():
        lower = svc.lower()
        existing = lower_to_canonical.get(lower)
        if existing is None or count > existing[1]:
            lower_to_canonical[lower] = (svc, count)
    canonical_services = sorted(name for name, _ in lower_to_canonical.values())

    # Profile exact-match rows so quarantined collisions can surface a factual hint
    profiles: dict[str, dict[str, Any]] = {}
    for rec in raw_records:
        raw_svc = str(rec.get("service") or "")
        canonical = lower_to_canonical.get(raw_svc.lower(), (raw_svc, 0))[0]
        if raw_svc != canonical:
            continue
        prof = profiles.setdefault(
            canonical,
            {"req_sum": 0.0, "p95_sum": 0.0, "p95_n": 0, "count": 0, "region": rec.get("region")},
        )
        if _is_valid_number(rec.get("requests")):
            prof["req_sum"] += rec["requests"]
        if _is_valid_number(rec.get("p95_ms")):
            prof["p95_sum"] += rec["p95_ms"]
            prof["p95_n"] += 1
        prof["count"] += 1

    seen_exact: dict[str, int] = {}
    seen_keys: dict[tuple[str, str], dict[str, Any]] = {}
    clean_rows: list[dict[str, Any]] = []
    duplicate_rows: list[dict[str, Any]] = []
    quarantined_rows: list[dict[str, Any]] = []

    for idx, rec in enumerate(raw_records):
        row_num = idx + 1
        rec_date = str(rec.get("date") or "")
        raw_svc = str(rec.get("service") or "").strip()
        lower = raw_svc.lower()
        canonical = lower_to_canonical.get(lower, (lower, 0))[0]
        key = (rec_date, lower)

        fingerprint = json.dumps(
            {
                "date": rec.get("date"),
                "service": rec.get("service"),
                "region": rec.get("region"),
                "requests": rec.get("requests"),
                "errors": rec.get("errors"),
                "p95_ms": rec.get("p95_ms"),
                "cost_usd": rec.get("cost_usd"),
            },
            sort_keys=True,
        )

        # 1. Exact duplicate
        if fingerprint in seen_exact:
            first_row = seen_exact[fingerprint]
            duplicate_rows.append({"rowNumber": row_num, "firstRowNumber": first_row, "record": rec})
            raw_cost = rec.get("cost_usd")
            cost_str = f"${raw_cost:.2f}" if _is_valid_number(raw_cost) else "—"
            req_val = rec.get("requests")
            req_str = f"{int(req_val):,}" if _is_valid_number(req_val) else "—"
            issues.append(
                {
                    "id": f"dup-{row_num}",
                    "type": "duplicate_row",
                    "severity": "warning",
                    "date": rec_date,
                    "service": canonical,
                    "rowNumber": row_num,
                    "summary": f"Exact duplicate of row {first_row} ({rec_date}, {canonical})",
                    "treatment": "Dropped duplicate so requests, errors, and spend are not double-counted.",
                    "rawValue": f"{req_str} req · {cost_str}",
                }
            )
            continue
        seen_exact[fingerprint] = row_num

        # 2. Casing mismatch / suspected mislabel collision
        if raw_svc != canonical:
            collides = key in seen_keys
            suspected = _find_closest_service_match(rec, profiles, canonical)
            hint_text = (
                f" Traffic profile ({int(rec['requests']):,} req, {rec.get('p95_ms')} ms p95, "
                f"{rec.get('region')}) closely matches {suspected}, which is missing {rec_date}."
                if suspected and _is_valid_number(rec.get("requests"))
                else ""
            )
            quarantined_rows.append(
                {
                    "rowNumber": row_num,
                    "record": rec,
                    "collidesWith": canonical if collides else None,
                    "suspectedService": suspected,
                }
            )
            issues.append(
                {
                    "id": f"quar-{row_num}",
                    "type": "mislabeled_service",
                    "severity": "critical",
                    "date": rec_date,
                    "service": raw_svc,
                    "rowNumber": row_num,
                    "suspectedService": suspected,
                    "summary": f'Unexpected casing "{raw_svc}" collides with existing {canonical} row on {rec_date}.{hint_text}',
                    "treatment": (
                        "Quarantined out of aggregates to avoid corrupting payments-api or "
                        "inventing a 9th service. Pending operator verification."
                    ),
                    "rawValue": f"{rec.get('requests')} req · {rec.get('p95_ms') or '—'} ms · ${rec.get('cost_usd')}",
                }
            )
            continue

        # 3. Conflicting non-exact duplicate for the same (date, service)
        if key in seen_keys:
            quarantined_rows.append(
                {
                    "rowNumber": row_num,
                    "record": rec,
                    "collidesWith": canonical,
                    "suspectedService": None,
                }
            )
            issues.append(
                {
                    "id": f"coll-{row_num}",
                    "type": "key_collision",
                    "severity": "critical",
                    "date": rec_date,
                    "service": canonical,
                    "rowNumber": row_num,
                    "summary": f"Conflicting row for ({rec_date}, {canonical}) at row {row_num}",
                    "treatment": "Kept first valid record and quarantined conflicting duplicate.",
                    "rawValue": f"{rec.get('requests')} req · ${rec.get('cost_usd')}",
                }
            )
            continue

        # 4. Field-level checks
        flags: list[str] = []
        raw_requests = rec.get("requests")
        requests = int(raw_requests) if _is_valid_number(raw_requests) and raw_requests >= 0 else None
        if requests is None:
            flags.append("invalid_requests")

        raw_errors = rec.get("errors")
        errors = (
            int(raw_errors)
            if _is_valid_number(raw_errors) and raw_errors >= 0 and (requests is None or raw_errors <= requests)
            else None
        )
        if errors is None:
            flags.append("invalid_errors")

        raw_p95 = rec.get("p95_ms")
        p95_ms: float | int | None = None
        if raw_p95 is None:
            flags.append("missing_p95")
            issues.append(
                {
                    "id": f"null-p95-{row_num}",
                    "type": "missing_latency",
                    "severity": "warning",
                    "date": rec_date,
                    "service": canonical,
                    "rowNumber": row_num,
                    "summary": f"Missing p95 latency (null) for {canonical} on {rec_date}",
                    "treatment": "Preserved as null (displayed as —) and excluded from latency averages and line paths.",
                    "rawValue": "p95_ms: null",
                }
            )
        elif not _is_valid_number(raw_p95) or raw_p95 < 0:
            flags.append("invalid_p95")
            issues.append(
                {
                    "id": f"bad-p95-{row_num}",
                    "type": "invalid_latency",
                    "severity": "warning",
                    "date": rec_date,
                    "service": canonical,
                    "rowNumber": row_num,
                    "summary": f"Invalid p95 latency ({raw_p95}) for {canonical} on {rec_date}",
                    "treatment": "Excluded from latency averages and flagged.",
                    "rawValue": f"p95_ms: {raw_p95}",
                }
            )
        else:
            p95_ms = raw_p95

        raw_cost = rec.get("cost_usd")
        cost_usd: float | None = None
        if raw_cost is None:
            flags.append("missing_cost")
            issues.append(
                {
                    "id": f"null-cost-{row_num}",
                    "type": "missing_cost",
                    "severity": "warning",
                    "date": rec_date,
                    "service": canonical,
                    "rowNumber": row_num,
                    "summary": f"Missing cost_usd for {canonical} on {rec_date}",
                    "treatment": "Excluded from spend totals.",
                    "rawValue": "cost_usd: null",
                }
            )
        elif not _is_valid_number(raw_cost) or raw_cost < 0:
            flags.append("negative_cost")
            issues.append(
                {
                    "id": f"neg-cost-{row_num}",
                    "type": "negative_cost",
                    "severity": "warning",
                    "date": rec_date,
                    "service": canonical,
                    "rowNumber": row_num,
                    "summary": f"Negative cost ({_format_signed_usd(float(raw_cost))}) for {canonical} on {rec_date} — likely sign-flip corruption",
                    "treatment": "Excluded from spend totals (set to null, raw preserved) rather than silently flipping the sign.",
                    "rawValue": f"cost_usd: {raw_cost}",
                }
            )
        else:
            cost_usd = float(raw_cost)

        cleaned = {
            "date": rec_date,
            "service": canonical,
            "region": rec.get("region") or "unknown",
            "requests": requests,
            "errors": errors,
            "error_rate": (errors / requests) if requests and requests > 0 and errors is not None else None,
            "p95_ms": p95_ms,
            "cost_usd": cost_usd,
            "raw_cost_usd": raw_cost if cost_usd is None else None,
            "cost_per_1k": ((cost_usd / requests) * 1000) if requests and requests > 0 and cost_usd is not None else None,
            "flags": flags,
            "row_number": row_num,
        }
        seen_keys[key] = cleaned
        clean_rows.append(cleaned)

    clean_rows.sort(key=lambda r: (r["date"], r["service"]))
    dates = sorted(raw_date_set)

    missing_slots: list[dict[str, Any]] = []
    for d in dates:
        for svc in canonical_services:
            if (d, svc.lower()) not in seen_keys:
                matched_quar = next(
                    (q for q in quarantined_rows if q["record"].get("date") == d and q["suspectedService"] == svc),
                    None,
                )
                missing_slots.append(
                    {
                        "date": d,
                        "service": svc,
                        "suspectedRowNumber": matched_quar["rowNumber"] if matched_quar else None,
                    }
                )
                hint = (
                    f' (quarantined row {matched_quar["rowNumber"]} "{matched_quar["record"]["service"]}" matches its profile)'
                    if matched_quar
                    else ""
                )
                issues.append(
                    {
                        "id": f"miss-{d}-{svc}",
                        "type": "missing_slot",
                        "severity": "warning",
                        "date": d,
                        "service": svc,
                        "rowNumber": None,
                        "summary": f"No verified record for {svc} on {d}{hint}",
                        "treatment": "Left as an honest gap in time series and health strip.",
                        "rawValue": "missing row",
                    }
                )

    sev_rank = {"critical": 0, "warning": 1, "info": 2}
    issues.sort(key=lambda i: (sev_rank.get(i["severity"], 3), -int(i["date"].replace("-", "") or 0)))

    expected_grid = len(dates) * len(canonical_services)
    issue_type_counts: dict[str, int] = {}
    for iss in issues:
        issue_type_counts[iss["type"]] = issue_type_counts.get(iss["type"], 0) + 1

    return {
        "rows": clean_rows,
        "services": canonical_services,
        "dates": dates,
        "dateRange": {"min": dates[0] if dates else None, "max": dates[-1] if dates else None},
        "dataQuality": {
            "rawRowCount": len(raw_records),
            "cleanRowCount": len(clean_rows),
            "expectedGridCount": expected_grid,
            "duplicatesRemoved": len(duplicate_rows),
            "quarantinedCount": len(quarantined_rows),
            "missingSlotCount": len(missing_slots),
            "outOfOrderCount": out_of_order_count,
            "invalidCostCount": sum(1 for i in issues if i["type"] in ("negative_cost", "missing_cost")),
            "missingLatencyCount": sum(1 for i in issues if i["type"] in ("missing_latency", "invalid_latency")),
            "issueCount": len(issues),
            "issueTypeCounts": issue_type_counts,
            "reconciliationOk": (
                len(raw_records) - len(duplicate_rows) - len(quarantined_rows) == len(clean_rows)
                and len(clean_rows) + len(missing_slots) == expected_grid
            ),
            "missingSlots": missing_slots,
            "quarantinedRows": quarantined_rows,
            "issues": issues,
        },
    }


def load_data_from_file(file_path: Path | str = DEFAULT_DATA_PATH) -> dict[str, Any]:
    path = Path(file_path)
    raw = json.loads(path.read_text(encoding="utf-8"))
    return load_and_clean_data(raw)
