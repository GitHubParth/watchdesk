"""Health check route."""

from __future__ import annotations

from fastapi import APIRouter, Request

from backend.schemas.telemetry import HealthResponse

router = APIRouter(prefix="/api", tags=["health"])


@router.get("/health", response_model=HealthResponse)
def get_health(request: Request) -> HealthResponse:
    dataset = request.app.state.repository.dataset
    return HealthResponse(
        ok=True,
        rows=len(dataset["rows"]),
        services=len(dataset["services"]),
        reconciliationOk=dataset["dataQuality"]["reconciliationOk"],
    )
