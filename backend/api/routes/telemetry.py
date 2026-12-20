"""Telemetry, overview analytics, and data-quality audit routes."""

from __future__ import annotations

import re

from fastapi import APIRouter, HTTPException, Query, Request

from backend.schemas.telemetry import DataQualityResponse, OverviewResponse, ServicesResponse
from backend.services.analytics import build_dashboard_payload

ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

router = APIRouter(prefix="/api", tags=["telemetry"])


@router.get("/services", response_model=ServicesResponse)
def get_services(request: Request) -> ServicesResponse:
    dataset = request.app.state.repository.dataset
    return ServicesResponse(services=dataset["services"], dateRange=dataset["dateRange"])


@router.get("/data-quality", response_model=DataQualityResponse)
def get_data_quality(request: Request) -> dict:
    return request.app.state.repository.dataset["dataQuality"]


@router.get("/overview", response_model=OverviewResponse)
def get_overview(
    request: Request,
    service: str = Query(default="all", description="Canonical service name or 'all'"),
    date_from: str = Query(default="", alias="from", description="Start date YYYY-MM-DD"),
    date_to: str = Query(default="", alias="to", description="End date YYYY-MM-DD"),
    q: str = Query(default="", description="Search service, region, date, or status keyword"),
) -> dict:
    if date_from and not ISO_DATE_RE.match(date_from):
        raise HTTPException(status_code=400, detail='Invalid "from" date. Use YYYY-MM-DD.')
    if date_to and not ISO_DATE_RE.match(date_to):
        raise HTTPException(status_code=400, detail='Invalid "to" date. Use YYYY-MM-DD.')
    if date_from and date_to and date_from > date_to:
        raise HTTPException(status_code=400, detail='"from" date must be on or before "to" date.')

    dataset = request.app.state.repository.dataset
    return build_dashboard_payload(
        dataset,
        service=service,
        date_from=date_from or None,
        date_to=date_to or None,
        q=q,
    )
