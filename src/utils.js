export function cloneValue(value) {
  return JSON.parse(JSON.stringify(value));
}

export function formatPercent(value) {
  return `${(value * 100).toFixed(2)}%`;
}

export function formatCurrency(value) {
  return new Intl.NumberFormat("zh-CN", {
    style: "currency",
    currency: "CNY",
    maximumFractionDigits: 2,
  }).format(value);
}

export function toClassByProfit(value) {
  if (value > 0) return "positive";
  if (value < 0) return "negative";
  return "";
}

export function safeNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function isNewsWithinDays(publishedAt, days) {
  if (!publishedAt) return false;
  if (publishedAt.includes("今天")) return true;

  const normalized = publishedAt.replace(/\./g, "-").replace(/\//g, "-");
  const matched = normalized.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!matched) return false;

  const [, year, month, date] = matched;
  const target = new Date(Number(year), Number(month) - 1, Number(date));
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.floor((start - target) / (24 * 60 * 60 * 1000));
  return diffDays >= 0 && diffDays < days;
}
