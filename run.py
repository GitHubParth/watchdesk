"""One-command launcher for Watchdesk (FastAPI + built React/Vite frontend)."""

from __future__ import annotations

import os
import shutil
import socket
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
FRONTEND_DIR = ROOT / "frontend"
DIST_INDEX = FRONTEND_DIR / "dist" / "index.html"
VENV_PYTHON = ROOT / ".venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")


def ensure_venv() -> None:
    """If launched with system Python missing fastapi/uvicorn, re-exec inside .venv."""
    if not VENV_PYTHON.exists():
        return
    try:
        import fastapi  # noqa: F401
        import uvicorn  # noqa: F401
        return
    except ModuleNotFoundError:
        if Path(sys.executable).resolve() != VENV_PYTHON.resolve():
            raise SystemExit(subprocess.call([str(VENV_PYTHON), str(Path(__file__).resolve()), *sys.argv[1:]]))


def find_available_port(host: str, preferred: int) -> int:
    for port in range(preferred, preferred + 20):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind((host, port))
                return port
            except OSError:
                continue
    return preferred


def ensure_frontend_built() -> None:
    if DIST_INDEX.exists():
        return
    npm = shutil.which("npm")
    if not npm:
        raise RuntimeError("npm is required to build the React frontend on first run.")
    if not (FRONTEND_DIR / "node_modules").exists():
        print("Installing frontend dependencies...")
        subprocess.run([npm, "install"], cwd=FRONTEND_DIR, check=True)
    print("Building React frontend with Vite...")
    subprocess.run([npm, "run", "build"], cwd=FRONTEND_DIR, check=True)


def main() -> None:
    ensure_venv()
    ensure_frontend_built()
    preferred_port = int(os.environ.get("PORT", "8000"))
    host = os.environ.get("HOST", "127.0.0.1")
    port = find_available_port(host, preferred_port)
    if port != preferred_port:
        print(f"Port {preferred_port} is already in use; starting Watchdesk on port {port} instead.")

    import uvicorn

    print(f"Watchdesk running at http://{host}:{port}  (API docs: http://{host}:{port}/docs)")
    uvicorn.run("backend.main:app", host=host, port=port, reload=False)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        sys.exit(0)
