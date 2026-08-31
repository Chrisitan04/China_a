import { Building2, Download, FileSpreadsheet } from "lucide-react";
import { lazy, Suspense, useMemo } from "react";
import { downloadCsv } from "../lib/csv";
import {
  changeTone,
  compactDate,
  formatNumber,
  formatPercent,
  formatYi,
} from "../lib/format";
import { SegmentedControl } from "./Controls";
import { DataStatus, ErrorPanel, KpiStrip, LoadingPanel } from "./KpiStrip";
import {
  PerformanceTable,
  RawValuationTable,
  ValuationComparisonTable,
} from "./Tables";

const ValuationChart = lazy(() =>
  import("./Charts").then((module) => ({ default: module.ValuationChart })),
);
const PerformanceChart = lazy(() =>
  import("./Charts").then((module) => ({ default: module.PerformanceChart })),
);

function ChartFallback() {
  return <div className="chart-fallback">正在绘制图表</div>;
}

function SectionHeader({ title, meta, action }) {
  return (
    <div className="section-header">
      <div>
        <h2>{title}</h2>
        {meta && <span>{meta}</span>}
      </div>
      {action}
    </div>
  );
}

export function ValuationPage({ resource, comparison, onRetry }) {
  if (!resource.data) {
    if (resource.error) {
      return <ErrorPanel message={resource.error} onRetry={onRetry} />;
    }
    return <LoadingPanel />;
  }

  const data = resource.data;
  const sampleText = data.stats.sampleCount
    ? `${formatNumber(data.stats.sampleCount, 0)} 只样本`
    : null;
  const kpis = [
    {
      label: "当前估值",
      value: formatNumber(data.stats.current, 2),
      unit: data.metric.includes("pe") ? "PE" : "",
      tone: "blue",
      subtext: `均值 ${formatNumber(data.stats.mean, 2)}`,
    },
    {
      label: "历史分位",
      value: formatPercent(data.stats.percentile),
      tone: "green",
      subtext: `${data.years} 年观察区间`,
    },
    {
      label: "区间判断",
      value: data.stats.zone,
      tone: data.stats.zoneTone,
      subtext: `${data.bandLabel} · ${formatNumber(data.stats.low, 2)}–${formatNumber(data.stats.high, 2)}`,
    },
    {
      label: "数据日期",
      value: compactDate(data.stats.date),
      subtext: sampleText
        ? `${sampleText} · ${data.meta.observationCount} 个观测值`
        : `${data.meta.observationCount} 个观测值`,
    },
  ];

  return (
    <div className="page-stack">
      <DataStatus meta={data.meta} />
      <KpiStrip items={kpis} />
      <section className="content-panel chart-panel">
        <SectionHeader
          title={`${data.name} ${data.metricLabel}趋势`}
          meta={`${data.years} 年 · ${data.meta.methodology} · ${data.meta.source}`}
        />
        <Suspense fallback={<ChartFallback />}>
          <ValuationChart data={data} />
        </Suspense>
      </section>
      <section className="content-panel table-panel">
        <SectionHeader
          title="主要市场与指数估值对比"
          meta={
            comparison.loading
              ? "正在同步比较数据"
              : `${comparison.data?.metricLabel || "同口径市盈率"} · ${comparison.data?.bandLabel || data.bandLabel}`
          }
        />
        {comparison.error && !comparison.data ? (
          <ErrorPanel message={comparison.error} />
        ) : (
          <ValuationComparisonTable
            rows={comparison.data?.rows || []}
            showSampleCount={comparison.data?.metric === "aggregate_pe_ttm"}
          />
        )}
      </section>
    </div>
  );
}

export function PerformancePage({ resource, onRetry }) {
  if (!resource.data) {
    if (resource.error) {
      return <ErrorPanel message={resource.error} onRetry={onRetry} />;
    }
    return <LoadingPanel label="正在读取市值与财报数据" />;
  }

  const data = resource.data;
  const correlation = data.stats.trendCorrelation;
  const kpis = [
    {
      label: "最新总市值",
      value: formatYi(data.stats.latestMarketCap),
      tone: "red",
      subtext: `行情 ${compactDate(data.stats.marketDate)}`,
    },
    {
      label: `最新${data.metricLabel}`,
      value: formatYi(data.stats.latestPerformance),
      tone: "blue",
      subtext: `报告期 ${compactDate(data.stats.reportDate)}`,
    },
    {
      label: `${data.metricLabel}同比`,
      value: formatPercent(data.stats.latestYoy, true),
      tone: changeTone(data.stats.latestYoy),
      subtext: data.frequency === "annual" ? "年度口径" : "单季度口径",
    },
    {
      label: data.stats.valuationLabel,
      value: formatNumber(data.stats.valuation, 2),
      tone: "blue",
      subtext:
        correlation === null || correlation === undefined
          ? "趋势相关性 --"
          : `趋势相关性 ${formatPercent(correlation)}`,
      help: "趋势相关性为各报告期业绩与同期总市值的皮尔逊相关系数，仅描述同向程度。",
    },
  ];

  return (
    <div className="page-stack">
      <DataStatus meta={data.meta} />
      <div className="company-row">
        <span className="company-icon" aria-hidden="true">
          <Building2 size={22} />
        </span>
        <div>
          <h1>{data.code} {data.name}</h1>
          <span>更新至 {compactDate(data.stats.marketDate)}</span>
        </div>
      </div>
      <KpiStrip items={kpis} />
      <section className="content-panel chart-panel">
        <SectionHeader
          title={`${data.name} 市值与${data.metricLabel}增长趋势`}
          meta={`${data.frequency === "annual" ? "年度" : "单季度"}业绩 · 月末总市值 · 单位：亿元`}
        />
        <Suspense fallback={<ChartFallback />}>
          <PerformanceChart data={data} />
        </Suspense>
      </section>
      <section className="content-panel table-panel">
        <SectionHeader
          title={`${data.frequency === "annual" ? "年度" : "季度"}业绩明细`}
          meta={data.meta.source}
        />
        <PerformanceTable rows={data.rows} />
      </section>
    </div>
  );
}

function ExportButton({ onClick }) {
  return (
    <button type="button" className="primary-outline-button export-button" onClick={onClick}>
      <Download size={16} aria-hidden="true" />
      导出 CSV
    </button>
  );
}

export function DetailsPage({
  mode,
  onModeChange,
  valuation,
  performance,
  loading,
  error,
  onRetry,
}) {
  const activeData = mode === "valuation" ? valuation : performance;
  const exportConfig = useMemo(() => {
    if (!activeData) return null;
    if (mode === "valuation") {
      return {
        filename: `${activeData.name}-${activeData.metricLabel}-${activeData.stats.date}.csv`,
        columns: [
          { key: "date", label: "日期" },
          { key: "value", label: activeData.metricLabel },
          { key: "indexValue", label: "指数点位" },
          ...(activeData.series.some(
            (row) => row.sampleCount !== null && row.sampleCount !== undefined,
          )
            ? [{ key: "sampleCount", label: "样本数" }]
            : []),
        ],
        rows: activeData.series,
      };
    }
    return {
      filename: `${activeData.code}-${activeData.name}-业绩明细.csv`,
      columns: [
        { key: "reportDate", label: "报告期" },
        { key: "revenue", label: "营业收入（亿元）" },
        { key: "revenueYoy", label: "营收同比（%）" },
        { key: "netProfit", label: "归母净利润（亿元）" },
        { key: "netProfitYoy", label: "净利同比（%）" },
        { key: "adjustedProfit", label: "扣非净利润（亿元）" },
        { key: "marketCap", label: "期末总市值（亿元）" },
        { key: "ps", label: "市销率 PS" },
      ],
      rows: activeData.rows,
    };
  }, [activeData, mode]);

  return (
    <div className="page-stack details-page">
      <section className="details-toolbar">
        <div className="details-title">
          <FileSpreadsheet size={21} aria-hidden="true" />
          <div>
            <h1>数据明细</h1>
            <span>{activeData?.meta?.source || "市场与财报原始序列"}</span>
          </div>
        </div>
        <div className="details-actions">
          <SegmentedControl
            value={mode}
            options={[
              { key: "valuation", label: "指数估值" },
              { key: "performance", label: "个股业绩" },
            ]}
            onChange={onModeChange}
            ariaLabel="明细数据类型"
          />
          <ExportButton
            onClick={() =>
              exportConfig &&
              downloadCsv(exportConfig.filename, exportConfig.columns, exportConfig.rows)
            }
          />
        </div>
      </section>

      {loading && !activeData ? (
        <LoadingPanel label="正在整理明细数据" />
      ) : error && !activeData ? (
        <ErrorPanel message={error} onRetry={onRetry} />
      ) : (
        <section className="content-panel table-panel raw-data-panel">
          <SectionHeader
            title={
              mode === "valuation"
                ? `${activeData?.name || ""}估值历史明细`
                : `${activeData?.code || ""} ${activeData?.name || ""}业绩历史明细`
            }
            meta={
              mode === "valuation"
                ? `${activeData?.series?.length || 0} 条记录`
                : `${activeData?.rows?.length || 0} 个报告期`
            }
          />
          {mode === "valuation" ? (
            <RawValuationTable data={activeData} />
          ) : (
            <PerformanceTable rows={activeData?.rows || []} />
          )}
        </section>
      )}
    </div>
  );
}
