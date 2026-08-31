from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .data_service import (
    ROOT,
    get_stock_performance,
    get_valuation,
    get_valuation_comparison,
    public_config,
    search_stocks,
)


app = FastAPI(
    title="A股估值雷达 API",
    description="A股指数估值与个股市值/业绩趋势监控",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://127.0.0.1:5173", "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/config")
def config() -> dict:
    return public_config()


@app.get("/api/valuation/{key}")
def valuation(
    key: str,
    metric: str | None = None,
    years: int = Query(default=8, ge=1, le=20),
    band_method: str = "std",
    refresh: bool = False,
) -> dict:
    try:
        return get_valuation(
            key,
            metric=metric,
            years=years,
            band_method=band_method,
            refresh=refresh,
        )
    except (KeyError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/valuation-comparison")
def valuation_comparison(
    years: int = Query(default=8, ge=1, le=20),
    metric: str = "aggregate_pe_ttm",
    band_method: str = "std",
    refresh: bool = False,
) -> dict:
    try:
        return get_valuation_comparison(
            years=years,
            metric=metric,
            band_method=band_method,
            refresh=refresh,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/stocks/search")
def stocks_search(q: str = "") -> dict[str, list[dict[str, str]]]:
    return {"results": search_stocks(q)}


@app.get("/api/stocks/{code}/performance")
def stock_performance(
    code: str,
    metric: str = "revenue",
    frequency: str = "annual",
    years: int = Query(default=8, ge=1, le=15),
    refresh: bool = False,
) -> dict:
    try:
        return get_stock_performance(
            code,
            metric=metric,
            frequency=frequency,
            years=years,
            refresh=refresh,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


DIST_DIR = Path(ROOT) / "frontend" / "dist"
if DIST_DIR.exists():
    assets_dir = DIST_DIR / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def frontend(full_path: str) -> FileResponse:
        candidate = DIST_DIR / full_path
        if full_path and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(DIST_DIR / "index.html")
