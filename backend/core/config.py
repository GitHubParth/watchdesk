"""Centralized application settings and environment configuration."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent.parent


def _parse_csv_env(name: str) -> list[str]:
    raw = os.environ.get(name, "").strip()
    if not raw:
        return []
    return [item.strip() for item in raw.split(",") if item.strip()]


@dataclass(frozen=True)
class Settings:
    app_name: str = "Watchdesk Operations API"
    version: str = "2.1.0"
    description: str = "Cleaned 30-day service telemetry, regression detection, and data quality audit."
    host: str = field(default_factory=lambda: os.environ.get("HOST", "127.0.0.1"))
    port: int = field(default_factory=lambda: int(os.environ.get("PORT", "8000")))
    data_file: Path = field(
        default_factory=lambda: Path(os.environ.get("DATA_FILE", str(ROOT_DIR / "service-usage.json")))
    )
    frontend_dist: Path = field(default_factory=lambda: ROOT_DIR / "frontend" / "dist")
    cors_origins_env: list[str] = field(default_factory=lambda: _parse_csv_env("CORS_ORIGINS"))
    default_cors_origins: tuple[str, ...] = (
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    )
    local_origin_regex: str = r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$"

    @property
    def allow_origins(self) -> list[str]:
        return self.cors_origins_env if self.cors_origins_env else list(self.default_cors_origins)

    @property
    def allow_origin_regex(self) -> str | None:
        return None if self.cors_origins_env else self.local_origin_regex


settings = Settings()
