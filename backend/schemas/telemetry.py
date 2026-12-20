"""Pydantic v2 response schemas defining the Watchdesk API contract."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, ConfigDict


class _FlexModel(BaseModel):
    model_config = ConfigDict(extra="allow")


class HealthResponse(BaseModel):
    ok: bool
    rows: int
    services: int
    reconciliationOk: bool


class DateRangeModel(BaseModel):
    min: str | None = None
    max: str | None = None


class ServicesResponse(BaseModel):
    services: list[str]
    dateRange: DateRangeModel


class DataQualityIssue(_FlexModel):
    id: str
    type: str
    severity: str
    date: str
    service: str
    rowNumber: int | None = None
    summary: str
    treatment: str
    rawValue: str


class DataQualityResponse(_FlexModel):
    rawRowCount: int
    cleanRowCount: int
    expectedGridCount: int
    duplicatesRemoved: int
    quarantinedCount: int
    missingSlotCount: int
    outOfOrderCount: int
    invalidCostCount: int
    missingLatencyCount: int
    issueCount: int
    issueTypeCounts: dict[str, int]
    reconciliationOk: bool
    missingSlots: list[dict[str, Any]]
    quarantinedRows: list[dict[str, Any]]
    issues: list[DataQualityIssue]


class OverviewResponse(_FlexModel):
    meta: dict[str, Any]
    kpis: dict[str, Any]
    comparison: dict[str, Any] | None = None
    insights: list[dict[str, Any]]
    services: list[dict[str, Any]]
    timeSeries: list[dict[str, Any]]
    healthMatrix: list[dict[str, Any]]
    dates: list[str]
    dataQuality: dict[str, Any]
    rows: list[dict[str, Any]]
