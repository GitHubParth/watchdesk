"""FastAPI application factory assembling config, repository, middleware, routes, and SPA serving."""

from __future__ import annotations

import sys
from pathlib import Path

# Support direct execution (`python backend/main.py`) from the repository root or IDE Run button
_ROOT = str(Path(__file__).resolve().parent.parent)
if _ROOT not in sys.path:
    sys.path.insert(0, _ROOT)

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from backend.api.routes import health, telemetry
from backend.core.config import settings
from backend.repositories.usage_repository import UsageRepository


def create_app(data_path: Path | str | None = None) -> FastAPI:
    repository = UsageRepository(data_path=data_path)
    # Warm dataset cache on startup so ingest errors fail fast rather than on first request
    _ = repository.dataset

    app = FastAPI(
        title=settings.app_name,
        version=settings.version,
        description=settings.description,
    )
    app.state.repository = repository

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allow_origins,
        allow_origin_regex=settings.allow_origin_regex,
        allow_credentials=False,
        allow_methods=["GET", "HEAD", "OPTIONS"],
        allow_headers=["*"],
    )

    app.include_router(health.router)
    app.include_router(telemetry.router)

    dist_dir = settings.frontend_dist
    if (dist_dir / "assets").exists():
        app.mount("/assets", StaticFiles(directory=dist_dir / "assets"), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API route not found")
        candidate = (dist_dir / full_path).resolve()
        if full_path and candidate.is_file() and str(candidate).startswith(str(dist_dir.resolve())):
            return FileResponse(candidate)
        index_file = dist_dir / "index.html"
        if index_file.exists():
            return FileResponse(index_file)
        return {
            "message": "Frontend not built yet. Run `python run.py` or `npm run build` in frontend/.",
            "docs": "/docs",
        }

    return app


app = create_app()


if __name__ == "__main__":
    import uvicorn

    from run import find_available_port

    port = find_available_port(settings.host, settings.port)
    uvicorn.run("backend.main:app", host=settings.host, port=port, reload=False)
