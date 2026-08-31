from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
import json
import math
import re
import threading
import time
from pathlib import Path
from typing import Any, Callable

import akshare as ak
import pandas as pd
import requests


ROOT = Path(__file__).resolve().parent.parent
CACHE_DIR = ROOT / "data_cache"
CACHE_DIR.mkdir(parents=True, exist_ok=True)
CACHE_TTL_SECONDS = 6 * 60 * 60

_MEMORY_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}
_CACHE_LOCK = threading.Lock()
_CACHE_KEY_LOCKS: dict[str, threading.Lock] = {}
_AKSHARE_LOCK = threading.RLock()
_STOCK_SEARCH_LOCK = threading.Lock()
_STOCK_SEARCH_CACHE: dict[str, tuple[float, list[dict[str, str]]]] = {}
_STOCK_NAMES: dict[str, str] = {}

STOCK_SEARCH_CACHE_TTL_SECONDS = 24 * 60 * 60
EASTMONEY_STOCK_SEARCH_URL = "https://searchapi.eastmoney.com/api/suggest/get"
EASTMONEY_STOCK_SEARCH_TOKEN = "D43BF722C8E33ADE375A69DC72058F68"


INDEX_CONFIGS: dict[str, dict[str, Any]] = {
    "all_a": {
        "name": "全部A股",
        "provider": "all_a",
        "aggregate_symbol": "000985",
        "aggregate_universe": "中证全指",
        "default_metric": "aggregate_pe_ttm",
        "metrics": [
            "aggregate_pe_ttm",
            "median_pe_ttm",
            "average_pe_ttm",
            "average_pe_static",
        ],
        "base": 37.0,
    },
    "shanghai": {
        "name": "上证A股",
        "provider": "market",
        "symbol": "上证",
        "aggregate_symbol": "000001",
        "aggregate_universe": "上证综指",
        "default_metric": "aggregate_pe_ttm",
        "metrics": ["aggregate_pe_ttm", "average_pe"],
        "base": 17.0,
    },
    "shenzhen": {
        "name": "深证A股",
        "provider": "market",
        "symbol": "深证",
        "default_metric": "average_pe",
        "metrics": ["average_pe"],
        "base": 30.0,
    },
    "hs300": {
        "name": "沪深300",
        "provider": "index",
        "symbol": "沪深300",
        "aggregate_symbol": "000300",
        "aggregate_universe": "沪深300",
        "default_metric": "aggregate_pe_ttm",
        "metrics": ["aggregate_pe_ttm", "median_pe_ttm", "pe_static"],
        "base": 13.5,
    },
    "sse50": {
        "name": "上证50",
        "provider": "index",
        "symbol": "上证50",
        "aggregate_symbol": "000016",
        "aggregate_universe": "上证50",
        "default_metric": "aggregate_pe_ttm",
        "metrics": ["aggregate_pe_ttm", "median_pe_ttm", "pe_static"],
        "base": 11.5,
    },
    "csi500": {
        "name": "中证500",
        "provider": "index",
        "symbol": "中证500",
        "aggregate_symbol": "000905",
        "aggregate_universe": "中证500",
        "default_metric": "aggregate_pe_ttm",
        "metrics": ["aggregate_pe_ttm", "median_pe_ttm", "pe_static"],
        "base": 24.0,
    },
    "csi1000": {
        "name": "中证1000",
        "provider": "index",
        "symbol": "中证1000",
        "aggregate_symbol": "000852",
        "aggregate_universe": "中证1000",
        "default_metric": "aggregate_pe_ttm",
        "metrics": ["aggregate_pe_ttm", "median_pe_ttm", "pe_static"],
        "base": 33.0,
    },
    "sz100": {
        "name": "深证100",
        "provider": "index",
        "symbol": "深证100",
        "default_metric": "aggregate_pe_ttm",
        "metrics": ["aggregate_pe_ttm", "median_pe_ttm", "pe_static"],
        "base": 21.0,
    },
    "chinext": {
        "name": "创业板",
        "provider": "market",
        "symbol": "创业板",
        "default_metric": "average_pe",
        "metrics": ["average_pe"],
        "base": 43.0,
    },
    "star": {
        "name": "科创板",
        "provider": "market",
        "symbol": "科创版",
        "default_metric": "average_pe",
        "metrics": ["average_pe"],
        "base": 72.0,
    },
}

METRIC_LABELS = {
    "aggregate_pe_ttm": "整体市盈率 PE(TTM)",
    "pe_static": "静态市盈率 PE(LYR)",
    "median_pe_ttm": "市盈率中位数 PE(TTM)",
    "average_pe_ttm": "等权平均市盈率 PE(TTM)",
    "average_pe_static": "等权平均静态市盈率",
    "average_pe": "平均市盈率 PE",
}

INDEX_COLUMN_MAP = {
    "aggregate_pe_ttm": "滚动市盈率",
    "pe_static": "静态市盈率",
    "median_pe_ttm": "滚动市盈率中位数",
}

ALL_A_COLUMN_MAP = {
    "median_pe_ttm": "middlePETTM",
    "average_pe_ttm": "averagePETTM",
    "average_pe_static": "averagePELYR",
}

COMPARISON_KEYS = {
    "aggregate_pe_ttm": [
        "all_a",
        "shanghai",
        "hs300",
        "sse50",
        "csi500",
        "csi1000",
    ],
    "median_pe_ttm": [
        "all_a",
        "hs300",
        "sse50",
        "csi500",
        "csi1000",
        "sz100",
    ],
}

BAND_METHODS = {
    "std": {"label": "均值±标准差", "short_label": "均值 ± 1σ"},
    "quantile": {"label": "20/80分位", "short_label": "20% / 80%分位"},
}


COMMON_STOCKS = [
    {"code": "002415", "name": "海康威视"},
    {"code": "600519", "name": "贵州茅台"},
    {"code": "300750", "name": "宁德时代"},
    {"code": "002594", "name": "比亚迪"},
    {"code": "601318", "name": "中国平安"},
    {"code": "600036", "name": "招商银行"},
    {"code": "000333", "name": "美的集团"},
    {"code": "000858", "name": "五粮液"},
    {"code": "000651", "name": "格力电器"},
    {"code": "300059", "name": "东方财富"},
    {"code": "600276", "name": "恒瑞医药"},
    {"code": "600900", "name": "长江电力"},
    {"code": "601899", "name": "紫金矿业"},
    {"code": "601088", "name": "中国神华"},
    {"code": "601398", "name": "工商银行"},
    {"code": "601857", "name": "中国石油"},
    {"code": "601012", "name": "隆基绿能"},
    {"code": "603259", "name": "药明康德"},
    {"code": "688981", "name": "中芯国际"},
    {"code": "000001", "name": "平安银行"},
]

_STOCK_NAMES.update({stock["code"]: stock["name"] for stock in COMMON_STOCKS})


PERFORMANCE_METRICS = {
    "revenue": {
        "label": "营业收入",
        "column": "营业总收入",
        "yoy_column": "营业总收入同比增长率",
        "valuation_column": "市销率",
        "valuation_label": "市销率 PS",
    },
    "net_profit": {
        "label": "归母净利润",
        "column": "净利润",
        "yoy_column": "净利润同比增长率",
        "valuation_column": "PE(TTM)",
        "valuation_label": "市盈率 PE(TTM)",
    },
    "adjusted_profit": {
        "label": "扣非净利润",
        "column": "扣非净利润",
        "yoy_column": "扣非净利润同比增长率",
        "valuation_column": "PE(TTM)",
        "valuation_label": "市盈率 PE(TTM)",
    },
}


def public_config() -> dict[str, Any]:
    indexes = []
    for key, config in INDEX_CONFIGS.items():
        indexes.append(
            {
                "key": key,
                "name": config["name"],
                "defaultMetric": config["default_metric"],
                "metrics": [
                    {"key": metric, "label": METRIC_LABELS[metric]}
                    for metric in config["metrics"]
                ],
            }
        )
    return {
        "indexes": indexes,
        "comparisonKeys": COMPARISON_KEYS,
        "bandMethods": [
            {"key": key, "label": value["label"]}
            for key, value in BAND_METHODS.items()
        ],
        "yearRanges": [1, 3, 5, 8, 10, 15],
        "stocks": COMMON_STOCKS,
        "performanceMetrics": [
            {"key": key, "label": value["label"]}
            for key, value in PERFORMANCE_METRICS.items()
        ],
        "frequencies": [
            {"key": "annual", "label": "年度"},
            {"key": "quarterly", "label": "季度"},
        ],
        "cacheTtlHours": CACHE_TTL_SECONDS // 3600,
        "sources": ["中证指数", "乐咕乐股", "东方财富", "同花顺", "AKShare"],
    }


def _clone(payload: dict[str, Any]) -> dict[str, Any]:
    return json.loads(json.dumps(payload, ensure_ascii=False))


def _cache_file(key: str) -> Path:
    safe_key = re.sub(r"[^a-zA-Z0-9_.-]+", "_", key)
    return CACHE_DIR / f"{safe_key}.json"


def _read_disk_cache(key: str) -> dict[str, Any] | None:
    path = _cache_file(key)
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None


def _write_disk_cache(key: str, payload: dict[str, Any]) -> None:
    path = _cache_file(key)
    temp_path = path.with_suffix(".tmp")
    temp_path.write_text(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    temp_path.replace(path)


def _mark_cache_state(
    payload: dict[str, Any], state: str, warning: str | None = None
) -> dict[str, Any]:
    result = _clone(payload)
    meta = result.setdefault("meta", {})
    meta["cacheStatus"] = state
    if warning:
        meta["warning"] = warning
    else:
        meta.pop("warning", None)
    return result


def _cached(
    key: str,
    producer: Callable[[], dict[str, Any]],
    fallback: Callable[[], dict[str, Any]],
    refresh: bool,
) -> dict[str, Any]:
    requested_at = time.time()
    if not refresh:
        with _CACHE_LOCK:
            cached = _MEMORY_CACHE.get(key)
        if cached and requested_at - cached[0] < CACHE_TTL_SECONDS:
            return _mark_cache_state(cached[1], "cache")

        path = _cache_file(key)
        disk_payload = _read_disk_cache(key)
        if disk_payload and requested_at - path.stat().st_mtime < CACHE_TTL_SECONDS:
            with _CACHE_LOCK:
                _MEMORY_CACHE[key] = (requested_at, disk_payload)
            return _mark_cache_state(disk_payload, "cache")

    with _CACHE_LOCK:
        key_lock = _CACHE_KEY_LOCKS.setdefault(key, threading.Lock())

    with key_lock:
        now = time.time()
        with _CACHE_LOCK:
            cached = _MEMORY_CACHE.get(key)
        if cached and (
            (refresh and cached[0] >= requested_at)
            or (not refresh and now - cached[0] < CACHE_TTL_SECONDS)
        ):
            return _mark_cache_state(cached[1], "cache")

        try:
            payload = producer()
            payload = _mark_cache_state(payload, "live")
            completed_at = time.time()
            with _CACHE_LOCK:
                _MEMORY_CACHE[key] = (completed_at, payload)
            _write_disk_cache(key, payload)
            return payload
        except Exception as exc:  # Upstream market-data services occasionally reset requests.
            disk_payload = _read_disk_cache(key)
            if disk_payload:
                return _mark_cache_state(
                    disk_payload,
                    "stale",
                    f"实时接口暂不可用，已显示最近缓存：{type(exc).__name__}",
                )
            payload = fallback()
            return _mark_cache_state(
                payload,
                "demo",
                f"实时接口暂不可用，当前为演示数据：{type(exc).__name__}",
            )


def _finite(value: Any, digits: int = 4) -> float | None:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(number):
        return None
    return round(number, digits)


def _monthly_frame(frame: pd.DataFrame) -> pd.DataFrame:
    frame = frame.dropna(subset=["date", "value"]).sort_values("date")
    if frame.empty:
        return frame
    frame = frame.assign(_month=frame["date"].dt.to_period("M"))
    return frame.groupby("_month", sort=True).tail(1).drop(columns="_month")


def _valuation_frame(key: str, metric: str, years: int) -> pd.DataFrame:
    config = INDEX_CONFIGS[key]
    provider = config["provider"]

    if metric == "aggregate_pe_ttm" and config.get("aggregate_symbol"):
        end_date = pd.Timestamp.now(tz="Asia/Shanghai").normalize()
        start_date = end_date - pd.DateOffset(years=years, months=2)
        raw = ak.stock_zh_index_hist_csindex(
            symbol=config["aggregate_symbol"],
            start_date=start_date.strftime("%Y%m%d"),
            end_date=end_date.strftime("%Y%m%d"),
        )
        frame = pd.DataFrame(
            {
                "date": pd.to_datetime(raw["日期"], errors="coerce"),
                "value": pd.to_numeric(raw["滚动市盈率"], errors="coerce"),
                "index": pd.to_numeric(raw["收盘"], errors="coerce"),
                "sample_count": pd.to_numeric(raw["样本数量"], errors="coerce"),
            }
        )
        return _monthly_frame(frame)

    with _AKSHARE_LOCK:
        if provider == "market":
            raw = ak.stock_market_pe_lg(symbol=config["symbol"])
            value_column = "市盈率" if config["symbol"] == "科创版" else "平均市盈率"
            date_column = "日期"
            index_column = "总市值" if config["symbol"] == "科创版" else "指数"
        elif provider == "index":
            raw = ak.stock_index_pe_lg(symbol=config["symbol"])
            value_column = INDEX_COLUMN_MAP[metric]
            date_column = "日期"
            index_column = "指数"
        else:
            raw = ak.stock_a_ttm_lyr()
            value_column = ALL_A_COLUMN_MAP[metric]
            date_column = "date"
            index_column = "close"

    frame = pd.DataFrame(
        {
            "date": pd.to_datetime(raw[date_column], errors="coerce"),
            "value": pd.to_numeric(raw[value_column], errors="coerce"),
            "index": pd.to_numeric(raw[index_column], errors="coerce"),
            "sample_count": pd.NA,
        }
    )
    return _monthly_frame(frame)


def _valuation_meta(key: str, metric: str) -> dict[str, Any]:
    config = INDEX_CONFIGS[key]
    if metric == "aggregate_pe_ttm":
        if config.get("aggregate_symbol"):
            universe = config["aggregate_universe"]
            proxy_note = "（全A代理口径）" if key == "all_a" else ""
            return {
                "source": f"中证指数有限公司·{universe}{proxy_note}（通过 AKShare）",
                "methodology": "成分股整体滚动市盈率（指数公司口径）",
                "universe": universe,
                "isProxy": key == "all_a",
            }
        return {
            "source": "乐咕乐股（通过 AKShare）",
            "methodology": "成分股整体滚动市盈率（数据源口径）",
            "universe": config["name"],
            "isProxy": False,
        }
    if metric == "median_pe_ttm":
        return {
            "source": "乐咕乐股（通过 AKShare）",
            "methodology": "成分股个股 PE(TTM) 的截面中位数",
            "universe": config["name"],
            "isProxy": False,
        }
    return {
        "source": "乐咕乐股（通过 AKShare）",
        "methodology": METRIC_LABELS[metric],
        "universe": config["name"],
        "isProxy": False,
    }


def _valuation_payload(
    key: str,
    metric: str,
    years: int,
    frame: pd.DataFrame,
    band_method: str,
) -> dict[str, Any]:
    config = INDEX_CONFIGS[key]
    if frame.empty:
        raise ValueError("估值数据为空")

    end_date = frame["date"].max()
    start_date = end_date - pd.DateOffset(years=years)
    visible = frame[frame["date"] >= start_date].copy()
    if len(visible) < 2:
        visible = frame.tail(max(24, min(len(frame), years * 12)))

    values = visible["value"]
    current = float(values.iloc[-1])
    mean = float(values.mean())
    median = float(values.median())
    std_dev = float(values.std(ddof=0))
    std_low = mean - std_dev
    std_high = mean + std_dev
    quantile_low = float(values.quantile(0.2))
    quantile_high = float(values.quantile(0.8))
    low = std_low if band_method == "std" else quantile_low
    high = std_high if band_method == "std" else quantile_high
    percentile = float((values <= current).mean() * 100)
    zone = _zone(current, low, high, percentile)

    sample_values = visible.get("sample_count", pd.Series(dtype="float64")).dropna()
    sample_count = int(sample_values.iloc[-1]) if not sample_values.empty else None

    series = [
        {
            "date": row.date.strftime("%Y-%m-%d"),
            "value": _finite(row.value),
            "indexValue": _finite(row.index, 2),
            "sampleCount": (
                int(row.sample_count)
                if pd.notna(getattr(row, "sample_count", None))
                else None
            ),
        }
        for row in visible.itertuples()
    ]
    sparkline = [point["value"] for point in series[-36:] if point["value"] is not None]

    return {
        "key": key,
        "name": config["name"],
        "metric": metric,
        "metricLabel": METRIC_LABELS[metric],
        "bandMethod": band_method,
        "bandLabel": BAND_METHODS[band_method]["short_label"],
        "years": years,
        "series": series,
        "sparkline": sparkline,
        "stats": {
            "current": _finite(current, 2),
            "mean": _finite(mean, 2),
            "median": _finite(median, 2),
            "stdDev": _finite(std_dev, 2),
            "stdLow": _finite(std_low, 2),
            "stdHigh": _finite(std_high, 2),
            "quantileLow": _finite(quantile_low, 2),
            "quantileHigh": _finite(quantile_high, 2),
            "low": _finite(low, 2),
            "high": _finite(high, 2),
            "percentile": _finite(percentile, 1),
            "zone": zone[0],
            "zoneTone": zone[1],
            "maximum": _finite(values.max(), 2),
            "minimum": _finite(values.min(), 2),
            "date": end_date.strftime("%Y-%m-%d"),
            "sampleCount": sample_count,
        },
        "meta": {
            **_valuation_meta(key, metric),
            "updatedAt": pd.Timestamp.now(tz="Asia/Shanghai").isoformat(timespec="seconds"),
            "observationCount": len(series),
        },
    }


def _zone(
    current: float, low: float, high: float, percentile: float
) -> tuple[str, str]:
    if current <= low:
        return "低估", "low"
    if current >= high:
        return "高估", "very-high"
    if percentile >= 70:
        return "偏高", "high"
    return "合理", "normal"


def _demo_valuation(
    key: str, metric: str, years: int, band_method: str
) -> dict[str, Any]:
    config = INDEX_CONFIGS[key]
    base = float(config["base"])
    dates = pd.date_range(end=pd.Timestamp.now().normalize(), periods=years * 12 + 1, freq="ME")
    rows = []
    for position, date in enumerate(dates):
        wave = math.sin(position / 5.2) * base * 0.12
        cycle = math.sin(position / 17.0 + 1.3) * base * 0.08
        value = max(base * 0.55, base + wave + cycle)
        rows.append({"date": date, "value": value, "index": 3000 + position * 5})
    return _valuation_payload(
        key, metric, years, pd.DataFrame(rows), band_method=band_method
    )


def get_valuation(
    key: str,
    metric: str | None = None,
    years: int = 8,
    band_method: str = "std",
    refresh: bool = False,
) -> dict[str, Any]:
    if key not in INDEX_CONFIGS:
        raise KeyError(f"未知指数：{key}")
    config = INDEX_CONFIGS[key]
    selected_metric = metric or config["default_metric"]
    if selected_metric == "pe_ttm":
        selected_metric = "aggregate_pe_ttm"
    if selected_metric not in config["metrics"]:
        raise ValueError(f"{config['name']} 不支持指标 {selected_metric}")
    if band_method not in BAND_METHODS:
        raise ValueError(f"不支持的参考线算法：{band_method}")
    years = max(1, min(int(years), 20))
    cache_key = f"valuation_{key}_{selected_metric}_{band_method}_{years}y"
    return _cached(
        cache_key,
        lambda: _valuation_payload(
            key,
            selected_metric,
            years,
            _valuation_frame(key, selected_metric, years),
            band_method=band_method,
        ),
        lambda: _demo_valuation(key, selected_metric, years, band_method),
        refresh,
    )


def get_valuation_comparison(
    years: int = 8,
    metric: str = "aggregate_pe_ttm",
    band_method: str = "std",
    refresh: bool = False,
) -> dict[str, Any]:
    years = max(1, min(int(years), 20))
    if metric == "pe_ttm":
        metric = "aggregate_pe_ttm"
    comparison_metric = (
        "median_pe_ttm" if metric == "median_pe_ttm" else "aggregate_pe_ttm"
    )
    if band_method not in BAND_METHODS:
        raise ValueError(f"不支持的参考线算法：{band_method}")

    keys = COMPARISON_KEYS[comparison_metric]

    def load_row(key: str) -> dict[str, Any]:
        payload = get_valuation(
            key,
            comparison_metric,
            years=years,
            band_method=band_method,
            refresh=refresh,
        )
        return {
            "key": key,
            "name": payload["name"],
            "metricLabel": payload["metricLabel"],
            "stats": payload["stats"],
            "sparkline": payload["sparkline"],
            "meta": payload["meta"],
            "cacheStatus": payload["meta"].get("cacheStatus", "live"),
        }

    with ThreadPoolExecutor(max_workers=min(6, len(keys))) as executor:
        rows = list(executor.map(load_row, keys))

    return {
        "years": years,
        "metric": comparison_metric,
        "metricLabel": METRIC_LABELS[comparison_metric],
        "bandMethod": band_method,
        "bandLabel": BAND_METHODS[band_method]["short_label"],
        "rows": rows,
    }


def _search_eastmoney(query: str) -> list[dict[str, str]]:
    cache_key = query.strip().casefold()
    now = time.time()
    with _STOCK_SEARCH_LOCK:
        cached = _STOCK_SEARCH_CACHE.get(cache_key)
    if cached and now - cached[0] < STOCK_SEARCH_CACHE_TTL_SECONDS:
        return [dict(stock) for stock in cached[1]]

    response = requests.get(
        EASTMONEY_STOCK_SEARCH_URL,
        params={
            "input": query.strip(),
            "type": "14",
            "token": EASTMONEY_STOCK_SEARCH_TOKEN,
            "count": "10",
        },
        headers={"User-Agent": "Mozilla/5.0"},
        timeout=8,
    )
    response.raise_for_status()
    table = response.json().get("QuotationCodeTable") or {}
    raw_results = table.get("Data") or []

    results: list[dict[str, str]] = []
    seen: set[str] = set()
    for item in raw_results:
        code = str(item.get("UnifiedCode") or item.get("Code") or "").strip()
        name = str(item.get("Name") or "").strip()
        if (
            item.get("Classify") != "AStock"
            or not re.fullmatch(r"\d{6}", code)
            or not name
            or code in seen
        ):
            continue
        seen.add(code)
        results.append({"code": code, "name": name})

    with _STOCK_SEARCH_LOCK:
        _STOCK_SEARCH_CACHE[cache_key] = (now, results)
        _STOCK_NAMES.update({stock["code"]: stock["name"] for stock in results})
    return [dict(stock) for stock in results]


def search_stocks(query: str) -> list[dict[str, str]]:
    query_text = query.strip()
    normalized = query_text.casefold()
    if not normalized:
        return COMMON_STOCKS[:10]

    local_results = [
        stock
        for stock in COMMON_STOCKS
        if normalized in stock["code"] or normalized in stock["name"].casefold()
    ]
    try:
        remote_results = _search_eastmoney(query_text)
    except (requests.RequestException, ValueError, TypeError, KeyError):
        remote_results = []

    results: list[dict[str, str]] = []
    seen: set[str] = set()
    for stock in [*local_results, *remote_results]:
        if stock["code"] not in seen:
            seen.add(stock["code"])
            results.append(stock)

    if re.fullmatch(r"\d{6}", normalized) and not any(
        stock["code"] == normalized for stock in results
    ):
        with _STOCK_SEARCH_LOCK:
            fallback_name = _STOCK_NAMES.get(normalized, "按代码查询")
        results.insert(0, {"code": normalized, "name": fallback_name})
    return results[:10]


def _stock_name(code: str) -> str:
    with _STOCK_SEARCH_LOCK:
        known_name = _STOCK_NAMES.get(code)
    if known_name:
        return known_name

    try:
        matches = _search_eastmoney(code)
        exact_match = next((stock for stock in matches if stock["code"] == code), None)
        if exact_match:
            return exact_match["name"]
    except (requests.RequestException, ValueError, TypeError, KeyError):
        pass

    try:
        with _AKSHARE_LOCK:
            info = ak.stock_individual_info_em(symbol=code, timeout=8)
        if {"item", "value"}.issubset(info.columns):
            mapping = dict(zip(info["item"], info["value"]))
            return str(mapping.get("股票简称") or mapping.get("股票名称") or code)
    except Exception:
        pass
    return code


def _parse_amount_yi(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        number = float(value)
        return number / 100_000_000 if abs(number) >= 10_000_000 else number
    text = str(value).strip().replace(",", "")
    if not text or text.lower() in {"false", "none", "nan", "--", "-"}:
        return None
    multiplier = 1.0
    if "万亿" in text:
        multiplier = 10_000.0
    elif "亿" in text:
        multiplier = 1.0
    elif "万" in text:
        multiplier = 0.0001
    elif "元" in text:
        multiplier = 0.00000001
    match = re.search(r"[-+]?\d+(?:\.\d+)?", text)
    return float(match.group()) * multiplier if match else None


def _parse_percent(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    match = re.search(r"[-+]?\d+(?:\.\d+)?", str(value).replace(",", ""))
    return float(match.group()) if match else None


def _report_date(value: Any, frequency: str) -> pd.Timestamp | None:
    if frequency == "annual":
        match = re.search(r"(19|20)\d{2}", str(value))
        if not match:
            return None
        return pd.Timestamp(f"{match.group()}-12-31")
    date = pd.to_datetime(value, errors="coerce")
    return None if pd.isna(date) else date


def _nearest_cap(cap_frame: pd.DataFrame, report_date: pd.Timestamp) -> float | None:
    eligible = cap_frame[cap_frame["date"] <= report_date]
    if eligible.empty:
        eligible = cap_frame[cap_frame["date"] >= report_date]
        if eligible.empty:
            return None
        return _finite(eligible.iloc[0]["market_cap"], 2)
    return _finite(eligible.iloc[-1]["market_cap"], 2)


def _performance_payload(
    code: str,
    metric: str,
    frequency: str,
    years: int,
    value_raw: pd.DataFrame,
    financial_raw: pd.DataFrame,
) -> dict[str, Any]:
    metric_config = PERFORMANCE_METRICS[metric]
    market = pd.DataFrame(
        {
            "date": pd.to_datetime(value_raw["数据日期"], errors="coerce"),
            "market_cap": pd.to_numeric(value_raw["总市值"], errors="coerce")
            / 100_000_000,
            "pe_ttm": pd.to_numeric(value_raw["PE(TTM)"], errors="coerce"),
            "ps": pd.to_numeric(value_raw["市销率"], errors="coerce"),
        }
    ).dropna(subset=["date", "market_cap"])
    market = market.sort_values("date")
    if market.empty:
        raise ValueError("个股市值数据为空")

    latest_market_date = market["date"].max()
    cutoff = latest_market_date - pd.DateOffset(years=years)
    visible_market = market[market["date"] >= cutoff].copy()
    if visible_market.empty:
        visible_market = market.tail(252 * years)

    report_rows: list[dict[str, Any]] = []
    for row in financial_raw.to_dict(orient="records"):
        date = _report_date(row.get("报告期"), frequency)
        if date is None or date < cutoff:
            continue
        report_rows.append(
            {
                "date": date,
                "performance": _parse_amount_yi(row.get(metric_config["column"])),
                "yoy": _parse_percent(row.get(metric_config["yoy_column"])),
                "revenue": _parse_amount_yi(row.get("营业总收入")),
                "revenueYoy": _parse_percent(row.get("营业总收入同比增长率")),
                "netProfit": _parse_amount_yi(row.get("净利润")),
                "netProfitYoy": _parse_percent(row.get("净利润同比增长率")),
                "adjustedProfit": _parse_amount_yi(row.get("扣非净利润")),
                "adjustedProfitYoy": _parse_percent(
                    row.get("扣非净利润同比增长率")
                ),
            }
        )

    performance = pd.DataFrame(report_rows)
    if performance.empty:
        raise ValueError("个股业绩数据为空")
    performance = performance.sort_values("date").drop_duplicates("date", keep="last")

    period_rows = []
    for row in performance.to_dict(orient="records"):
        market_cap = _nearest_cap(market, row["date"])
        revenue = row["revenue"]
        period_rows.append(
            {
                "reportDate": row["date"].strftime("%Y-%m-%d"),
                "performance": _finite(row["performance"], 2),
                "yoy": _finite(row["yoy"], 2),
                "revenue": _finite(revenue, 2),
                "revenueYoy": _finite(row["revenueYoy"], 2),
                "netProfit": _finite(row["netProfit"], 2),
                "netProfitYoy": _finite(row["netProfitYoy"], 2),
                "adjustedProfit": _finite(row["adjustedProfit"], 2),
                "adjustedProfitYoy": _finite(row["adjustedProfitYoy"], 2),
                "marketCap": market_cap,
                "ps": _finite(market_cap / revenue, 2)
                if market_cap is not None and revenue not in (None, 0)
                else None,
            }
        )

    monthly_market = (
        visible_market.set_index("date")["market_cap"].resample("ME").last().dropna()
    )
    market_series = [
        {"date": date.strftime("%Y-%m-%d"), "value": _finite(value, 2)}
        for date, value in monthly_market.items()
    ]

    latest_market = market.iloc[-1]
    latest_period = period_rows[-1]
    valid_pairs = [
        (row["performance"], row["marketCap"])
        for row in period_rows
        if row["performance"] is not None and row["marketCap"] is not None
    ]
    correlation = None
    if len(valid_pairs) >= 3:
        pair_frame = pd.DataFrame(valid_pairs, columns=["performance", "market_cap"])
        if pair_frame["performance"].nunique() > 1 and pair_frame["market_cap"].nunique() > 1:
            correlation = _finite(
                pair_frame["performance"].corr(pair_frame["market_cap"]) * 100, 1
            )

    valuation_value = (
        latest_market["ps"] if metric == "revenue" else latest_market["pe_ttm"]
    )
    name = _stock_name(code)

    return {
        "code": code,
        "name": name,
        "metric": metric,
        "metricLabel": metric_config["label"],
        "frequency": frequency,
        "years": years,
        "marketCapSeries": market_series,
        "performanceSeries": [
            {
                "date": row["reportDate"],
                "value": row["performance"],
                "yoy": row["yoy"],
            }
            for row in period_rows
            if row["performance"] is not None
        ],
        "rows": list(reversed(period_rows)),
        "stats": {
            "latestMarketCap": _finite(latest_market["market_cap"], 2),
            "latestPerformance": latest_period["performance"],
            "latestYoy": latest_period["yoy"],
            "trendCorrelation": correlation,
            "valuation": _finite(valuation_value, 2),
            "valuationLabel": metric_config["valuation_label"],
            "marketDate": latest_market_date.strftime("%Y-%m-%d"),
            "reportDate": latest_period["reportDate"],
        },
        "meta": {
            "source": "东方财富、同花顺（通过 AKShare）",
            "updatedAt": pd.Timestamp.now().isoformat(timespec="seconds"),
            "marketObservations": len(market_series),
            "reportObservations": len(period_rows),
        },
    }


def _demo_performance(
    code: str, metric: str, frequency: str, years: int
) -> dict[str, Any]:
    periods_per_year = 1 if frequency == "annual" else 4
    report_dates = pd.date_range(
        end=pd.Timestamp.now().normalize(),
        periods=years * periods_per_year,
        freq="YE" if frequency == "annual" else "QE",
    )
    base = 420.0 if metric == "revenue" else 82.0
    performance_rows = []
    for position, date in enumerate(report_dates):
        value = base * (1.075**position) * (1 + math.sin(position / 2.5) * 0.035)
        previous = performance_rows[-1]["value"] if performance_rows else None
        yoy = ((value / previous) - 1) * 100 if previous else None
        performance_rows.append({"date": date, "value": value, "yoy": yoy})

    market_dates = pd.date_range(
        start=report_dates.min(), end=pd.Timestamp.now().normalize(), freq="ME"
    )
    market_rows = []
    for position, date in enumerate(market_dates):
        market_value = 1100 + position * 15 + math.sin(position / 4.2) * 210
        market_rows.append({"date": date, "market_cap": max(650, market_value)})

    financial_raw = pd.DataFrame(
        [
            {
                "报告期": row["date"].strftime("%Y-%m-%d"),
                "营业总收入": f"{row['value']:.2f}亿",
                "营业总收入同比增长率": f"{row['yoy']:.2f}%" if row["yoy"] else False,
                "净利润": f"{row['value'] * 0.16:.2f}亿",
                "净利润同比增长率": f"{row['yoy']:.2f}%" if row["yoy"] else False,
                "扣非净利润": f"{row['value'] * 0.15:.2f}亿",
                "扣非净利润同比增长率": f"{row['yoy']:.2f}%" if row["yoy"] else False,
            }
            for row in performance_rows
        ]
    )
    value_raw = pd.DataFrame(
        [
            {
                "数据日期": row["date"].strftime("%Y-%m-%d"),
                "总市值": row["market_cap"] * 100_000_000,
                "PE(TTM)": 21.0,
                "市销率": 3.2,
            }
            for row in market_rows
        ]
    )
    return _performance_payload(
        code, metric, frequency, years, value_raw, financial_raw
    )


def get_stock_performance(
    code: str,
    metric: str = "revenue",
    frequency: str = "annual",
    years: int = 8,
    refresh: bool = False,
) -> dict[str, Any]:
    code = code.strip()
    if not re.fullmatch(r"\d{6}", code):
        raise ValueError("股票代码必须是 6 位数字")
    if metric not in PERFORMANCE_METRICS:
        raise ValueError(f"不支持的业绩指标：{metric}")
    if frequency not in {"annual", "quarterly"}:
        raise ValueError(f"不支持的报告频率：{frequency}")
    years = max(1, min(int(years), 15))
    indicator = "按年度" if frequency == "annual" else "按单季度"
    cache_key = f"stock_{code}_{metric}_{frequency}_{years}y"

    def producer() -> dict[str, Any]:
        with _AKSHARE_LOCK:
            value_raw = ak.stock_value_em(symbol=code)
            financial_raw = ak.stock_financial_abstract_ths(
                symbol=code, indicator=indicator
            )
        return _performance_payload(
            code, metric, frequency, years, value_raw, financial_raw
        )

    payload = _cached(
        cache_key,
        producer,
        lambda: _demo_performance(code, metric, frequency, years),
        refresh,
    )
    if payload.get("name") in {None, "", code, "按代码查询"}:
        payload["name"] = _stock_name(code)
    return payload
