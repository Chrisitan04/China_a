import { ArrowUpDown } from "lucide-react";
import { useMemo, useState } from "react";
import {
  changeTone,
  compactDate,
  formatNumber,
  formatPercent,
  formatYi,
} from "../lib/format";

function Sparkline({ values }) {
  const points = useMemo(() => {
    if (!values || values.length < 2) return "";
    const width = 92;
    const height = 28;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;
    return values
      .map((value, index) => {
        const x = (index / (values.length - 1)) * width;
        const y = height - 3 - ((value - min) / span) * (height - 6);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  }, [values]);

  if (!points) return null;
  return (
    <svg className="sparkline" viewBox="0 0 92 28" role="img" aria-label="近期估值走势">
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

function SortButton({ children, active, onClick }) {
  return (
    <button type="button" className={active ? "table-sort active" : "table-sort"} onClick={onClick}>
      {children}
      <ArrowUpDown size={13} aria-hidden="true" />
    </button>
  );
}

function sortValues(rows, key, direction) {
  return [...rows].sort((left, right) => {
    const a = key.includes("stats.") ? left.stats[key.split(".")[1]] : left[key];
    const b = key.includes("stats.") ? right.stats[key.split(".")[1]] : right[key];
    if (a === null || a === undefined) return 1;
    if (b === null || b === undefined) return -1;
    const result = typeof a === "string" ? a.localeCompare(b, "zh-CN") : Number(a) - Number(b);
    return direction === "asc" ? result : -result;
  });
}

export function ValuationComparisonTable({ rows = [], showSampleCount = true }) {
  const [sort, setSort] = useState({ key: "stats.percentile", direction: "desc" });
  const sortedRows = useMemo(
    () => sortValues(rows, sort.key, sort.direction),
    [rows, sort],
  );
  const changeSort = (key) => {
    setSort((current) => ({
      key,
      direction: current.key === key && current.direction === "desc" ? "asc" : "desc",
    }));
  };

  return (
    <div className="table-scroll">
      <table className="data-table valuation-table">
        <thead>
          <tr>
            <th>指数名称</th>
            <th>
              <SortButton active={sort.key === "stats.current"} onClick={() => changeSort("stats.current")}>
                当前估值
              </SortButton>
            </th>
            <th>
              <SortButton active={sort.key === "stats.percentile"} onClick={() => changeSort("stats.percentile")}>
                历史分位
              </SortButton>
            </th>
            <th>区间判断</th>
            <th>均值</th>
            <th>低估线</th>
            <th>高估线</th>
            {showSampleCount ? <th>样本数</th> : null}
            <th>数据日期</th>
          </tr>
        </thead>
        <tbody>
          {sortedRows.map((row) => (
            <tr key={row.key}>
              <td>
                <div className="index-name-cell">
                  <span title={row.meta?.source}>{row.name}</span>
                  <Sparkline values={row.sparkline} />
                </div>
              </td>
              <td className="numeric emphasis">{formatNumber(row.stats.current, 2)}</td>
              <td className="numeric">{formatPercent(row.stats.percentile)}</td>
              <td>
                <span className={`zone-text ${row.stats.zoneTone}`}>{row.stats.zone}</span>
              </td>
              <td className="numeric">{formatNumber(row.stats.mean, 2)}</td>
              <td className="numeric low-value">{formatNumber(row.stats.low, 2)}</td>
              <td className="numeric high-value">{formatNumber(row.stats.high, 2)}</td>
              {showSampleCount ? (
                <td className="numeric">{formatNumber(row.stats.sampleCount, 0)}</td>
              ) : null}
              <td>{compactDate(row.stats.date)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PerformanceTable({ rows = [] }) {
  const [sort, setSort] = useState({ key: "reportDate", direction: "desc" });
  const sortedRows = useMemo(
    () => sortValues(rows, sort.key, sort.direction),
    [rows, sort],
  );
  const changeSort = (key) => {
    setSort((current) => ({
      key,
      direction: current.key === key && current.direction === "desc" ? "asc" : "desc",
    }));
  };

  return (
    <div className="table-scroll">
      <table className="data-table performance-table">
        <thead>
          <tr>
            <th>
              <SortButton active={sort.key === "reportDate"} onClick={() => changeSort("reportDate")}>
                报告期
              </SortButton>
            </th>
            <th>
              <SortButton active={sort.key === "revenue"} onClick={() => changeSort("revenue")}>
                营业收入（亿元）
              </SortButton>
            </th>
            <th>营收同比</th>
            <th>
              <SortButton active={sort.key === "netProfit"} onClick={() => changeSort("netProfit")}>
                归母净利润（亿元）
              </SortButton>
            </th>
            <th>净利同比</th>
            <th>
              <SortButton active={sort.key === "marketCap"} onClick={() => changeSort("marketCap")}>
                期末总市值（亿元）
              </SortButton>
            </th>
            <th>市销率 PS</th>
          </tr>
        </thead>
        <tbody>
          {sortedRows.map((row) => (
            <tr key={row.reportDate}>
              <td>{compactDate(row.reportDate)}</td>
              <td className="numeric">{formatNumber(row.revenue, 2)}</td>
              <td className={`numeric ${changeTone(row.revenueYoy)}`}>
                {formatPercent(row.revenueYoy, true)}
              </td>
              <td className="numeric">{formatNumber(row.netProfit, 2)}</td>
              <td className={`numeric ${changeTone(row.netProfitYoy)}`}>
                {formatPercent(row.netProfitYoy, true)}
              </td>
              <td className="numeric">{formatNumber(row.marketCap, 2)}</td>
              <td className="numeric">{formatNumber(row.ps, 2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function RawValuationTable({ data }) {
  const rows = [...(data?.series || [])].reverse();
  const showSampleCount = rows.some(
    (row) => row.sampleCount !== null && row.sampleCount !== undefined,
  );
  return (
    <div className="table-scroll details-table-scroll">
      <table className="data-table raw-table">
        <thead>
          <tr>
            <th>日期</th>
            <th>{data?.metricLabel || "估值"}</th>
            <th>指数点位</th>
            {showSampleCount ? <th>样本数</th> : null}
            <th>相对均值</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.date}>
              <td>{compactDate(row.date)}</td>
              <td className="numeric emphasis">{formatNumber(row.value, 2)}</td>
              <td className="numeric">{formatNumber(row.indexValue, 2)}</td>
              {showSampleCount ? (
                <td className="numeric">{formatNumber(row.sampleCount, 0)}</td>
              ) : null}
              <td className={`numeric ${changeTone(row.value - data.stats.mean)}`}>
                {formatNumber(row.value - data.stats.mean, 2)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function CompactValue({ value, type = "number" }) {
  if (type === "yi") return formatYi(value);
  if (type === "percent") return formatPercent(value, true);
  return formatNumber(value, 2);
}
