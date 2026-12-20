"""Data access layer for cleaned service telemetry (swappable for SQL/Postgres)."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from backend.core.config import settings
from backend.services.cleaner import load_data_from_file


class UsageRepository:
    """Loads, validates, and caches the telemetry dataset in memory."""

    def __init__(self, data_path: Path | str | None = None) -> None:
        self._data_path = Path(data_path) if data_path else settings.data_file
        self._dataset: dict[str, Any] | None = None

    @property
    def dataset(self) -> dict[str, Any]:
        if self._dataset is None:
            self._dataset = load_data_from_file(self._data_path)
        return self._dataset

    def reload(self) -> dict[str, Any]:
        self._dataset = load_data_from_file(self._data_path)
        return self._dataset
