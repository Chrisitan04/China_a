import { AlertTriangle, Radar } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import AppShell from "./components/AppShell";
import { PerformanceControls, ValuationControls } from "./components/Controls";
import { DetailsPage, PerformancePage, ValuationPage } from "./components/Pages";

function useResource(loader, enabled = true) {
  const [state, setState] = useState({ data: null, loading: false, error: null });
  const [revision, setRevision] = useState(0);
  const forceRefresh = useRef(false);

  const refresh = useCallback(() => {
    forceRefresh.current = true;
    setRevision((value) => value + 1);
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    const refreshNow = forceRefresh.current;
    forceRefresh.current = false;
    setState((current) => ({ ...current, loading: true, error: null }));

    loader(refreshNow)
      .then((data) => {
        if (!cancelled) setState({ data, loading: false, error: null });
      })
      .catch((error) => {
        if (!cancelled) {
          setState((current) => ({
            ...current,
            loading: false,
            error: error.message || String(error),
          }));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, loader, revision]);

  return { ...state, refresh };
}

function StartupScreen({ error, onRetry }) {
  return (
    <div className="startup-screen">
      <span className="brand-mark large" aria-hidden="true">
        <Radar size={28} />
      </span>
      {error ? (
        <>
          <AlertTriangle size={24} aria-hidden="true" />
          <strong>程序配置读取失败</strong>
          <span>{error}</span>
          <button type="button" className="primary-outline-button" onClick={onRetry}>
            重新读取
          </button>
        </>
      ) : (
        <>
          <strong>A股估值雷达</strong>
          <span>正在启动数据工作台</span>
        </>
      )}
    </div>
  );
}

export default function App() {
  const configLoader = useCallback(() => api.config(), []);
  const configResource = useResource(configLoader);
  const config = configResource.data;

  const [activeTab, setActiveTab] = useState("valuation");
  const [detailMode, setDetailMode] = useState("valuation");
  const [indexKey, setIndexKey] = useState("hs300");
  const [valuationMetric, setValuationMetric] = useState("aggregate_pe_ttm");
  const [bandMethod, setBandMethod] = useState("std");
  const [valuationYears, setValuationYears] = useState(8);
  const [stockCode, setStockCode] = useState("002415");
  const [stockName, setStockName] = useState("海康威视");
  const [performanceMetric, setPerformanceMetric] = useState("revenue");
  const [frequency, setFrequency] = useState("annual");
  const [performanceYears, setPerformanceYears] = useState(8);

  const valuationEnabled =
    Boolean(config) &&
    (activeTab === "valuation" || (activeTab === "details" && detailMode === "valuation"));
  const comparisonEnabled = Boolean(config) && activeTab === "valuation";
  const performanceEnabled =
    Boolean(config) &&
    (activeTab === "performance" || (activeTab === "details" && detailMode === "performance"));

  const valuationLoader = useCallback(
    (refresh) =>
      api.valuation(indexKey, {
        metric: valuationMetric,
        band_method: bandMethod,
        years: valuationYears,
        refresh,
      }),
    [bandMethod, indexKey, valuationMetric, valuationYears],
  );
  const comparisonMetric =
    valuationMetric === "median_pe_ttm" ? "median_pe_ttm" : "aggregate_pe_ttm";
  const comparisonLoader = useCallback(
    (refresh) =>
      api.valuationComparison({
        metric: comparisonMetric,
        band_method: bandMethod,
        years: valuationYears,
        refresh,
      }),
    [bandMethod, comparisonMetric, valuationYears],
  );
  const performanceLoader = useCallback(
    (refresh) =>
      api.stockPerformance(stockCode, {
        metric: performanceMetric,
        frequency,
        years: performanceYears,
        refresh,
      }),
    [frequency, performanceMetric, performanceYears, stockCode],
  );

  const valuationResource = useResource(valuationLoader, valuationEnabled);
  const comparisonResource = useResource(comparisonLoader, comparisonEnabled);
  const performanceResource = useResource(performanceLoader, performanceEnabled);

  if (!config) {
    return (
      <StartupScreen
        error={configResource.error}
        onRetry={configResource.refresh}
      />
    );
  }

  const handleIndexChange = (nextKey) => {
    const nextIndex = config.indexes.find((item) => item.key === nextKey);
    setIndexKey(nextKey);
    setValuationMetric(nextIndex?.defaultMetric || "aggregate_pe_ttm");
  };

  const refreshValuation = () => {
    valuationResource.refresh();
    comparisonResource.refresh();
  };
  const refreshPerformance = () => performanceResource.refresh();
  const refreshActive = () => {
    if (activeTab === "valuation") refreshValuation();
    else if (activeTab === "performance") refreshPerformance();
    else if (detailMode === "valuation") valuationResource.refresh();
    else performanceResource.refresh();
  };

  const activeResource =
    activeTab === "valuation" || (activeTab === "details" && detailMode === "valuation")
      ? valuationResource
      : performanceResource;
  const dataDate =
    activeResource.data?.stats?.date || activeResource.data?.stats?.marketDate || "--";
  const refreshing = activeResource.loading;
  const displayStockName =
    performanceResource.data?.code === stockCode
      ? performanceResource.data.name
      : stockName;

  const renderValuationControls = () => (
    <ValuationControls
      config={config}
      indexKey={indexKey}
      metric={valuationMetric}
      bandMethod={bandMethod}
      years={valuationYears}
      onIndexChange={handleIndexChange}
      onMetricChange={setValuationMetric}
      onBandMethodChange={setBandMethod}
      onYearsChange={setValuationYears}
      onRefresh={refreshValuation}
      loading={valuationResource.loading || comparisonResource.loading}
    />
  );
  const renderPerformanceControls = () => (
    <PerformanceControls
      config={config}
      stockCode={stockCode}
      stockName={displayStockName}
      metric={performanceMetric}
      frequency={frequency}
      years={performanceYears}
      onStockChange={(code, name) => {
        setStockCode(code);
        setStockName(name);
      }}
      onMetricChange={setPerformanceMetric}
      onFrequencyChange={setFrequency}
      onYearsChange={setPerformanceYears}
      onRefresh={refreshPerformance}
      loading={performanceResource.loading}
    />
  );

  return (
    <AppShell
      activeTab={activeTab}
      onTabChange={setActiveTab}
      renderSidebar={
        activeTab === "valuation" || (activeTab === "details" && detailMode === "valuation")
          ? renderValuationControls
          : renderPerformanceControls
      }
      dataDate={dataDate}
      onRefresh={refreshActive}
      refreshing={refreshing}
    >
      {activeTab === "valuation" && (
        <ValuationPage
          resource={valuationResource}
          comparison={comparisonResource}
          onRetry={refreshValuation}
        />
      )}
      {activeTab === "performance" && (
        <PerformancePage resource={performanceResource} onRetry={refreshPerformance} />
      )}
      {activeTab === "details" && (
        <DetailsPage
          mode={detailMode}
          onModeChange={setDetailMode}
          valuation={valuationResource.data}
          performance={performanceResource.data}
          loading={activeResource.loading}
          error={activeResource.error}
          onRetry={refreshActive}
        />
      )}
    </AppShell>
  );
}
