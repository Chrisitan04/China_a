import { AlertTriangle, DatabaseZap, Info } from "lucide-react";

export function KpiStrip({ items }) {
  return (
    <section className="kpi-strip" aria-label="关键指标">
      {items.map((item) => (
        <div className="kpi-item" key={item.label}>
          <div className="kpi-label">
            {item.label}
            {item.help && (
              <span title={item.help} aria-label={item.help}>
                <Info size={14} aria-hidden="true" />
              </span>
            )}
          </div>
          <div className={`kpi-value ${item.tone || ""}`}>
            {item.value}
            {item.unit && <small>{item.unit}</small>}
          </div>
          {item.subtext && <div className={`kpi-subtext ${item.subtone || ""}`}>{item.subtext}</div>}
        </div>
      ))}
    </section>
  );
}

export function DataStatus({ meta }) {
  if (!meta || !["stale", "demo"].includes(meta.cacheStatus)) return null;
  const demo = meta.cacheStatus === "demo";
  return (
    <div className={demo ? "status-banner demo" : "status-banner stale"} role="status">
      {demo ? <AlertTriangle size={17} aria-hidden="true" /> : <DatabaseZap size={17} aria-hidden="true" />}
      <span>{meta.warning}</span>
    </div>
  );
}

export function LoadingPanel({ label = "正在读取市场数据" }) {
  return (
    <div className="loading-panel" role="status">
      <span className="loading-line wide" />
      <span className="loading-line medium" />
      <div className="loading-chart">
        <span>{label}</span>
      </div>
    </div>
  );
}

export function ErrorPanel({ message, onRetry }) {
  return (
    <div className="error-panel" role="alert">
      <AlertTriangle size={22} aria-hidden="true" />
      <div>
        <strong>数据读取失败</strong>
        <p>{message}</p>
      </div>
      {onRetry && (
        <button type="button" className="primary-outline-button" onClick={onRetry}>
          重新读取
        </button>
      )}
    </div>
  );
}

