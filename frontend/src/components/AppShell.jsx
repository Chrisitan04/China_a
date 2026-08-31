import { CalendarDays, Menu, Radar, RefreshCw, X } from "lucide-react";
import { useEffect, useState } from "react";

const TABS = [
  { key: "valuation", label: "市场估值" },
  { key: "performance", label: "市值与业绩" },
  { key: "details", label: "数据明细" },
];

export default function AppShell({
  activeTab,
  onTabChange,
  renderSidebar,
  dataDate,
  onRefresh,
  refreshing,
  children,
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => setDrawerOpen(false), [activeTab]);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <Radar size={22} strokeWidth={2.1} />
          </span>
          <span>A股估值雷达</span>
        </div>

        <nav className="topnav" aria-label="主要页面">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              className={activeTab === tab.key ? "topnav-item active" : "topnav-item"}
              aria-current={activeTab === tab.key ? "page" : undefined}
              onClick={() => onTabChange(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        <div className="topbar-actions">
          <span className="data-date">
            <CalendarDays size={16} aria-hidden="true" />
            数据日期：{dataDate || "--"}
          </span>
          <button
            type="button"
            className="icon-text-button top-refresh"
            onClick={onRefresh}
            disabled={refreshing}
          >
            <RefreshCw
              size={17}
              className={refreshing ? "spin" : undefined}
              aria-hidden="true"
            />
            {refreshing ? "刷新中" : "刷新数据"}
          </button>
          <button
            type="button"
            className="icon-button mobile-filter-button"
            title="打开筛选"
            aria-label="打开筛选"
            onClick={() => setDrawerOpen(true)}
          >
            <Menu size={20} aria-hidden="true" />
          </button>
        </div>
      </header>

      <aside className="sidebar" aria-label="数据筛选">
        {renderSidebar()}
      </aside>

      <main className="main-content">{children}</main>

      {drawerOpen && (
        <div className="drawer-layer" role="presentation">
          <button
            type="button"
            className="drawer-backdrop"
            aria-label="关闭筛选"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="mobile-drawer" aria-label="移动端数据筛选">
            <div className="drawer-header">
              <strong>数据筛选</strong>
              <button
                type="button"
                className="icon-button"
                title="关闭"
                aria-label="关闭筛选"
                onClick={() => setDrawerOpen(false)}
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            {renderSidebar()}
          </aside>
        </div>
      )}
    </div>
  );
}

