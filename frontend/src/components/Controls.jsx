import { LoaderCircle, RefreshCw, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../api";

export function SegmentedControl({ value, options, onChange, ariaLabel }) {
  return (
    <div className="segmented-control" role="group" aria-label={ariaLabel}>
      {options.map((option) => (
        <button
          key={option.key}
          type="button"
          className={value === option.key ? "active" : undefined}
          aria-pressed={value === option.key}
          onClick={() => onChange(option.key)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function ControlGroup({ label, children }) {
  return (
    <div className="control-group">
      <span className="control-label">{label}</span>
      {children}
    </div>
  );
}

function YearsControl({ years, yearRanges, onChange }) {
  const visible = yearRanges.filter((year) => [1, 3, 5, 8, 10].includes(year));
  return (
    <SegmentedControl
      value={String(years)}
      options={visible.map((year) => ({ key: String(year), label: `${year}年` }))}
      onChange={(value) => onChange(Number(value))}
      ariaLabel="时间范围"
    />
  );
}

export function RefreshButton({ onClick, loading }) {
  return (
    <button
      type="button"
      className="primary-outline-button sidebar-refresh"
      onClick={onClick}
      disabled={loading}
    >
      <RefreshCw
        size={17}
        className={loading ? "spin" : undefined}
        aria-hidden="true"
      />
      {loading ? "刷新中" : "刷新数据"}
    </button>
  );
}

export function ValuationControls({
  config,
  indexKey,
  metric,
  bandMethod,
  years,
  onIndexChange,
  onMetricChange,
  onBandMethodChange,
  onYearsChange,
  onRefresh,
  loading,
}) {
  const index = config.indexes.find((item) => item.key === indexKey);
  return (
    <div className="sidebar-content">
      <div className="sidebar-title">市场估值</div>
      <ControlGroup label="市场或指数">
        <select value={indexKey} onChange={(event) => onIndexChange(event.target.value)}>
          {config.indexes.map((item) => (
            <option key={item.key} value={item.key}>
              {item.name}
            </option>
          ))}
        </select>
      </ControlGroup>
      <ControlGroup label="估值口径">
        <select value={metric} onChange={(event) => onMetricChange(event.target.value)}>
          {(index?.metrics || []).map((item) => (
            <option key={item.key} value={item.key}>
              {item.label}
            </option>
          ))}
        </select>
      </ControlGroup>
      <ControlGroup label="参考线算法">
        <SegmentedControl
          value={bandMethod}
          options={config.bandMethods}
          onChange={onBandMethodChange}
          ariaLabel="参考线算法"
        />
      </ControlGroup>
      <ControlGroup label="时间范围">
        <YearsControl years={years} yearRanges={config.yearRanges} onChange={onYearsChange} />
      </ControlGroup>
      <RefreshButton onClick={onRefresh} loading={loading} />
    </div>
  );
}

function StockPicker({ code, name, stocks, onSelect }) {
  const [query, setQuery] = useState(`${code}${name ? ` ${name}` : ""}`);
  const [focused, setFocused] = useState(false);
  const [suggestions, setSuggestions] = useState(stocks.slice(0, 8));
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    setQuery(`${code}${name ? ` ${name}` : ""}`);
    setSuggestions(stocks.slice(0, 8));
  }, [code, name, stocks]);

  useEffect(() => {
    if (!focused) return undefined;
    const normalized = query.trim().toLowerCase();
    const selectedLabel = `${code} ${name || ""}`.trim().toLowerCase();
    if (!normalized || normalized === selectedLabel) {
      setSuggestions(stocks.slice(0, 8));
      setSearching(false);
      return undefined;
    }

    const localResults = stocks
      .filter(
        (stock) =>
          stock.code.includes(normalized) || stock.name.toLowerCase().includes(normalized),
      )
      .slice(0, 8);
    setSuggestions(localResults);

    let cancelled = false;
    const timer = window.setTimeout(() => {
      setSearching(true);
      api.stockSearch(query.trim())
        .then((response) => {
          if (!cancelled) setSuggestions((response.results || []).slice(0, 8));
        })
        .catch(() => {
          if (!cancelled && localResults.length === 0) setSuggestions([]);
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [code, focused, name, query, stocks]);

  const selectStock = (stock) => {
    onSelect(stock.code, stock.name === "按代码查询" ? "" : stock.name);
    setQuery(`${stock.code}${stock.name !== "按代码查询" ? ` ${stock.name}` : ""}`);
    setFocused(false);
  };

  const submit = async () => {
    const trimmed = query.trim();
    const codeMatch = query.match(/\d{6}/);
    const exactCode = codeMatch?.[0];
    const currentMatch = suggestions.find(
      (stock) => stock.code === exactCode || stock.name === trimmed,
    );
    if (currentMatch) {
      selectStock(currentMatch);
      return;
    }

    setSearching(true);
    let results = [];
    try {
      const response = await api.stockSearch(trimmed);
      results = response.results || [];
      setSuggestions(results.slice(0, 8));
    } catch {
      results = [];
    } finally {
      setSearching(false);
    }

    const matched = results.find(
      (stock) => stock.code === exactCode || stock.name === trimmed,
    ) || (results.length === 1 ? results[0] : null);
    if (matched) {
      selectStock(matched);
    } else {
      setFocused(true);
    }
  };

  return (
    <div className="stock-picker">
      <div className="search-input-wrap">
        <input
          type="search"
          value={query}
          placeholder="输入股票代码或公司名称"
          aria-label="股票代码或公司名称"
          onFocus={() => setFocused(true)}
          onBlur={() => window.setTimeout(() => setFocused(false), 140)}
          onChange={(event) => {
            setQuery(event.target.value);
            setFocused(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") submit();
          }}
        />
        <button
          type="button"
          title="查询股票"
          aria-label="查询股票"
          aria-busy={searching}
          onClick={submit}
        >
          {searching ? (
            <LoaderCircle size={17} className="spin" aria-hidden="true" />
          ) : (
            <Search size={17} aria-hidden="true" />
          )}
        </button>
      </div>
      {focused && (
        <div className="stock-suggestions" role="listbox">
          {suggestions.map((stock) => (
            <button
              key={stock.code}
              type="button"
              role="option"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => selectStock(stock)}
            >
              <span>{stock.name}</span>
              <code>{stock.code}</code>
            </button>
          ))}
          {searching && suggestions.length === 0 && (
            <div className="stock-suggestion-state" role="status">
              <LoaderCircle size={15} className="spin" aria-hidden="true" />
              正在搜索 A 股
            </div>
          )}
          {!searching && suggestions.length === 0 && query.trim() && (
            <div className="stock-suggestion-state" role="status">
              未找到匹配的 A 股
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function PerformanceControls({
  config,
  stockCode,
  stockName,
  metric,
  frequency,
  years,
  onStockChange,
  onMetricChange,
  onFrequencyChange,
  onYearsChange,
  onRefresh,
  loading,
}) {
  return (
    <div className="sidebar-content">
      <div className="sidebar-title">个股分析</div>
      <ControlGroup label="股票">
        <StockPicker
          code={stockCode}
          name={stockName}
          stocks={config.stocks}
          onSelect={onStockChange}
        />
      </ControlGroup>
      <ControlGroup label="业绩指标">
        <select value={metric} onChange={(event) => onMetricChange(event.target.value)}>
          {config.performanceMetrics.map((item) => (
            <option key={item.key} value={item.key}>
              {item.label}
            </option>
          ))}
        </select>
      </ControlGroup>
      <ControlGroup label="报告频率">
        <SegmentedControl
          value={frequency}
          options={config.frequencies}
          onChange={onFrequencyChange}
          ariaLabel="报告频率"
        />
      </ControlGroup>
      <ControlGroup label="时间范围">
        <YearsControl years={years} yearRanges={config.yearRanges} onChange={onYearsChange} />
      </ControlGroup>
      <RefreshButton onClick={onRefresh} loading={loading} />
    </div>
  );
}
