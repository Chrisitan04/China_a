export function formatNumber(value, digits = 2) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "--";
  }
  return Number(value).toLocaleString("zh-CN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatYi(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "--";
  }
  const number = Number(value);
  if (Math.abs(number) >= 10_000) {
    return `${formatNumber(number / 10_000, 2)} 万亿`;
  }
  return `${formatNumber(number, 2)} 亿`;
}

export function formatPercent(value, withSign = false) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "--";
  }
  const number = Number(value);
  const prefix = withSign && number > 0 ? "+" : "";
  return `${prefix}${formatNumber(number, 1)}%`;
}

export function changeTone(value) {
  if (value === null || value === undefined || Number(value) === 0) return "muted";
  return Number(value) > 0 ? "positive" : "negative";
}

export function compactDate(value) {
  if (!value) return "--";
  return String(value).slice(0, 10);
}

