import { BarChart, LineChart } from "echarts/charts";
import {
  AriaComponent,
  GridComponent,
  LegendComponent,
  TooltipComponent,
} from "echarts/components";
import * as echarts from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";
import ReactEChartsCore from "echarts-for-react/esm/core";
import { useMemo } from "react";
import { formatNumber } from "../lib/format";

echarts.use([
  AriaComponent,
  BarChart,
  CanvasRenderer,
  GridComponent,
  LegendComponent,
  LineChart,
  TooltipComponent,
]);

const COLORS = {
  blue: "#1677ff",
  yellow: "#f2a900",
  green: "#0aa66f",
  red: "#ef3f35",
  grid: "#e9edf3",
  axis: "#687386",
};

const commonOption = {
  animationDuration: 360,
  textStyle: {
    fontFamily: 'Inter, "PingFang SC", "Microsoft YaHei", Arial, sans-serif',
    color: "#1f2937",
  },
  aria: { enabled: true },
};

function axisLabelDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function ValuationChart({ data }) {
  const { series, stats, metricLabel, name, bandLabel } = data;
  const option = useMemo(() => {
    const dates = series.map((point) => point.date);
    const constant = (value) => dates.map((date) => [date, value]);
    return {
    ...commonOption,
    color: [COLORS.blue, COLORS.yellow, COLORS.green, COLORS.red],
    grid: { left: 56, right: 72, top: 24, bottom: 70, containLabel: false },
    legend: {
      bottom: 8,
      itemWidth: 24,
      itemHeight: 3,
      itemGap: 28,
      textStyle: { color: "#4b5565", fontSize: 13 },
      data: [metricLabel, "均值", "低估线", "高估线"],
    },
    tooltip: {
      trigger: "axis",
      backgroundColor: "rgba(255,255,255,.98)",
      borderColor: "#dfe5ed",
      borderWidth: 1,
      padding: [10, 12],
      textStyle: { color: "#202836", fontSize: 12 },
      axisPointer: { type: "line", lineStyle: { color: "#8c98a8", type: "dashed" } },
      formatter: (params) => {
        const current = params.find((item) => item.seriesName === metricLabel);
        if (!current) return "";
        return [
          `<strong>${current.axisValue}</strong>`,
          `${current.marker}${metricLabel}　${formatNumber(current.value[1], 2)}`,
          `<span style="color:${COLORS.yellow}">●</span> 均值　${formatNumber(stats.mean, 2)}`,
          `<span style="color:${COLORS.green}">●</span> 低估线（${bandLabel}）　${formatNumber(stats.low, 2)}`,
          `<span style="color:${COLORS.red}">●</span> 高估线（${bandLabel}）　${formatNumber(stats.high, 2)}`,
        ].join("<br/>");
      },
    },
    xAxis: {
      type: "time",
      boundaryGap: false,
      axisLine: { lineStyle: { color: "#aeb8c6" } },
      axisTick: { show: false },
      axisLabel: { color: COLORS.axis, fontSize: 11, formatter: axisLabelDate, hideOverlap: true },
      splitLine: { show: false },
    },
    yAxis: {
      type: "value",
      scale: true,
      name: metricLabel,
      nameTextStyle: { color: COLORS.axis, padding: [0, 0, 6, 0], fontSize: 11 },
      axisLabel: { color: COLORS.axis, fontSize: 11 },
      splitLine: { lineStyle: { color: COLORS.grid } },
    },
    series: [
      {
        name: metricLabel,
        type: "line",
        data: series.map((point) => [point.date, point.value]),
        showSymbol: false,
        symbolSize: 7,
        lineStyle: { width: 2.2, color: COLORS.blue },
        itemStyle: { color: COLORS.blue, borderColor: "#ffffff", borderWidth: 2 },
        emphasis: { focus: "series", scale: true },
        z: 5,
      },
      {
        name: "均值",
        type: "line",
        data: constant(stats.mean),
        showSymbol: false,
        silent: true,
        lineStyle: { width: 1.7, type: "dashed", color: COLORS.yellow },
      },
      {
        name: "低估线",
        type: "line",
        data: constant(stats.low),
        showSymbol: false,
        silent: true,
        lineStyle: { width: 1.7, type: "dashed", color: COLORS.green },
      },
      {
        name: "高估线",
        type: "line",
        data: constant(stats.high),
        showSymbol: false,
        silent: true,
        lineStyle: { width: 1.7, type: "dashed", color: COLORS.red },
      },
    ],
    };
  }, [bandLabel, metricLabel, series, stats]);

  return (
    <div className="chart-scroll" aria-label={`${name}${metricLabel}历史趋势图`}>
      <div className="chart-canvas">
        <ReactEChartsCore
          echarts={echarts}
          option={option}
          notMerge
          lazyUpdate
          style={{ height: 390 }}
        />
      </div>
    </div>
  );
}

export function PerformanceChart({ data }) {
  const { marketCapSeries, performanceSeries, metricLabel, name, frequency } = data;
  const option = useMemo(() => ({
    ...commonOption,
    color: [COLORS.blue, COLORS.red],
    grid: { left: 64, right: 72, top: 34, bottom: 70, containLabel: false },
    legend: {
      bottom: 8,
      itemWidth: 24,
      itemHeight: 8,
      itemGap: 30,
      textStyle: { color: "#4b5565", fontSize: 13 },
      data: [metricLabel, "总市值"],
    },
    tooltip: {
      trigger: "axis",
      backgroundColor: "rgba(255,255,255,.98)",
      borderColor: "#dfe5ed",
      borderWidth: 1,
      padding: [10, 12],
      textStyle: { color: "#202836", fontSize: 12 },
      axisPointer: { type: "line", lineStyle: { color: "#8c98a8", type: "dashed" } },
      valueFormatter: (value) => `${formatNumber(value, 2)} 亿元`,
    },
    xAxis: {
      type: "time",
      axisLine: { lineStyle: { color: "#aeb8c6" } },
      axisTick: { show: false },
      axisLabel: { color: COLORS.axis, fontSize: 11, formatter: axisLabelDate, hideOverlap: true },
      splitLine: { show: false },
    },
    yAxis: [
      {
        type: "value",
        name: `${metricLabel}（亿元）`,
        nameTextStyle: { color: COLORS.axis, fontSize: 11, padding: [0, 0, 6, 0] },
        axisLabel: { color: COLORS.axis, fontSize: 11 },
        splitLine: { lineStyle: { color: COLORS.grid } },
      },
      {
        type: "value",
        name: "总市值（亿元）",
        nameTextStyle: { color: COLORS.axis, fontSize: 11, padding: [0, 0, 6, 0] },
        axisLabel: { color: COLORS.axis, fontSize: 11 },
        splitLine: { show: false },
      },
    ],
    series: [
      {
        name: metricLabel,
        type: "bar",
        yAxisIndex: 0,
        data: performanceSeries.map((point) => [point.date, point.value]),
        barMaxWidth: frequency === "annual" ? 42 : 22,
        itemStyle: { color: COLORS.blue, borderRadius: [2, 2, 0, 0], opacity: 0.88 },
        emphasis: { itemStyle: { opacity: 1 } },
        z: 2,
      },
      {
        name: "总市值",
        type: "line",
        yAxisIndex: 1,
        data: marketCapSeries.map((point) => [point.date, point.value]),
        showSymbol: false,
        symbol: "circle",
        symbolSize: 7,
        lineStyle: { width: 2.4, color: COLORS.red },
        itemStyle: { color: COLORS.red, borderColor: "#ffffff", borderWidth: 2 },
        emphasis: { focus: "series", scale: true },
        z: 5,
      },
    ],
  }), [frequency, marketCapSeries, metricLabel, performanceSeries]);

  return (
    <div className="chart-scroll" aria-label={`${name}市值与${metricLabel}趋势对照图`}>
      <div className="chart-canvas chart-canvas-wide">
        <ReactEChartsCore
          echarts={echarts}
          option={option}
          notMerge
          lazyUpdate
          style={{ height: 410 }}
        />
      </div>
    </div>
  );
}
