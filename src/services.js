import {
  ESTIMATE_CACHE_MS,
  ESTIMATE_REFRESH_MS,
  FALLBACK_FUND_CATALOG,
  HISTORY_CACHE_MS,
} from "./config.js";
import { fetchFundEstimateApi, fetchFundHistoryApi, fetchFundNewsApi, loadFundCatalogApi } from "./api.js";
import {
  drawerFundCode,
  estimateRefreshTimer,
  estimateStore,
  fundCatalog,
  historyStore,
  newsStore,
  patchHistoryStore,
  patchNewsStore,
  setDrawerFundCode,
  setEstimateRefreshTimer,
  setEstimateStore,
  setFundCatalog,
  setFundCatalogReady,
  setSearchError,
  setSearchLoading,
  setSearchResults,
  state,
} from "./store.js";
import { cloneValue, safeNumber } from "./utils.js";

export function getFallbackEstimate(fund) {
  const now = new Date();
  const minutes = now.getHours() * 60 + now.getMinutes();
  const wave = Math.sin(minutes / 26) * 0.0036 + Math.cos(minutes / 19) * 0.0022;
  const holdingsBias = fund.holdingsBias || 1;
  const dailyChangeRate = fund.dailyChangeRate || 0;
  const intradayRate = dailyChangeRate * 0.5 + wave * holdingsBias;
  const estimatedNav = safeNumber(fund.latestNav) * (1 + intradayRate);

  return {
    code: fund.code,
    name: fund.name,
    latestNavDate: "",
    latestNav: safeNumber(fund.latestNav),
    estimatedNav,
    estimatedChangeRate: intradayRate,
    estimatedChangeAmount: estimatedNav - safeNumber(fund.latestNav),
    estimateTime: now.toLocaleString("zh-CN", { hour12: false }),
    fallback: true,
  };
}

export async function loadRemoteFundCatalog() {
  try {
    const list = await loadFundCatalogApi();
    setFundCatalog(list);
    setFundCatalogReady(true);
  } catch {
    setFundCatalog(cloneValue(FALLBACK_FUND_CATALOG));
    setFundCatalogReady(false);
  }
}

export function upsertFunds(nextFunds = []) {
  if (!nextFunds.length) return;

  const merged = [...fundCatalog];
  nextFunds.forEach((fund) => {
    if (!fund?.code) return;
    const index = merged.findIndex((item) => item.code === fund.code);
    if (index >= 0) {
      merged[index] = { ...merged[index], ...fund };
    } else {
      merged.unshift(fund);
    }
  });
  setFundCatalog(merged);
}

export async function searchFunds(keyword) {
  const normalized = keyword.trim();
  setSearchError("");

  if (!normalized) {
    setSearchResults([]);
    setSearchLoading(false);
    return;
  }

  setSearchLoading(true);
  try {
    const list = await loadFundCatalogApi(normalized);
    setSearchResults(list);
    upsertFunds(list);
    setFundCatalogReady(true);
  } catch {
    const localMatches = fundCatalog.filter((fund) => {
      const lowered = normalized.toLowerCase();
      return (
        fund.code.includes(lowered) ||
        (fund.name || "").toLowerCase().includes(lowered) ||
        (fund.shortName || "").toLowerCase().includes(lowered) ||
        (fund.pinyin || "").toLowerCase().includes(lowered)
      );
    });
    setSearchResults(localMatches);
    setSearchError("真实搜索暂时较慢，当前先展示本地可用结果。");
  } finally {
    setSearchLoading(false);
  }
}

export function buildFundFromEstimate(code, estimate) {
  return {
    code,
    name: estimate.name || code,
    shortName: estimate.name || code,
    type: estimate.raw?.fundtype || "未知类型",
    pinyin: "",
    latestNav: safeNumber(estimate.latestNav),
    dailyChangeRate: safeNumber(estimate.estimatedChangeRate),
    holdingsBias: 1,
  };
}

export async function ensureFundsLoaded(codes = []) {
  const uniqueCodes = [...new Set(codes)].filter(Boolean);
  const missingCodes = uniqueCodes.filter((code) => !getFundByCode(code));

  if (!missingCodes.length) return;

  const loadedFunds = await Promise.all(
    missingCodes.map(async (code) => {
      try {
        const estimate = await fetchFundEstimateApi(code);
        return buildFundFromEstimate(code, estimate);
      } catch {
        return null;
      }
    })
  );

  upsertFunds(loadedFunds.filter(Boolean));
}

export async function refreshEstimates(onUpdate) {
  const codes = [...new Set(state.watchlistCodes)].filter(Boolean);
  if (!codes.length) {
    setEstimateStore({});
    onUpdate?.();
    return;
  }

  const nextStore = { ...estimateStore };
  await Promise.all(
    codes.map(async (code) => {
      const fund = getFundByCode(code);
      const freshCache = nextStore[code]?.data && Date.now() - (nextStore[code]?.updatedAt || 0) < ESTIMATE_CACHE_MS;
      if (freshCache) {
        nextStore[code] = { ...nextStore[code], loading: false, error: false, cacheHit: true };
        return;
      }

      nextStore[code] = { ...nextStore[code], loading: true, cacheHit: false };
      try {
        const estimate = await fetchFundEstimateApi(code);
        nextStore[code] = {
          loading: false,
          error: false,
          cacheHit: false,
          data: estimate,
          updatedAt: Date.now(),
        };
      } catch {
        if (fund) {
          nextStore[code] = {
            loading: false,
            error: true,
            cacheHit: false,
            data: nextStore[code]?.data || getFallbackEstimate(fund),
            updatedAt: Date.now(),
          };
        }
      }
    })
  );

  setEstimateStore(nextStore);
  onUpdate?.();
}

export function scheduleEstimateRefresh(onUpdate) {
  if (estimateRefreshTimer) {
    clearInterval(estimateRefreshTimer);
  }
  setEstimateRefreshTimer(setInterval(() => refreshEstimates(onUpdate), ESTIMATE_REFRESH_MS));
}

export function getFundByCode(code) {
  return fundCatalog.find((fund) => fund.code === code) || FALLBACK_FUND_CATALOG.find((fund) => fund.code === code);
}

export function getPosition(code) {
  return state.positions[code] || { shares: 0, costNav: 0 };
}

export function getEstimateTone(rate) {
  if (rate >= 0.015) return "strong";
  if (rate > 0) return "warm";
  if (rate <= -0.015) return "weak";
  if (rate < 0) return "cool";
  return "flat";
}

export function getEstimateInfo(code, fund) {
  const cached = estimateStore[code];
  if (cached?.data) return cached.data;
  return getFallbackEstimate(fund);
}

export async function ensureHistoryLoaded(code, onUpdate) {
  const cached = historyStore[code];
  if (cached?.data && Date.now() - (cached.updatedAt || 0) < HISTORY_CACHE_MS) {
    return cached.data;
  }

  patchHistoryStore({ [code]: { ...(cached || {}), loading: true, error: false } });
  onUpdate?.();

  try {
    const data = await fetchFundHistoryApi(code);
    patchHistoryStore({
      [code]: {
        loading: false,
        error: false,
        data,
        updatedAt: Date.now(),
      },
    });
    onUpdate?.();
    return data;
  } catch {
    patchHistoryStore({
      [code]: {
        loading: false,
        error: true,
        data: cached?.data || { navSeries: [], accSeries: [], updatedAt: Date.now() },
        updatedAt: Date.now(),
      },
    });
    onUpdate?.();
    return historyStore[code]?.data;
  }
}

export async function ensureNewsLoaded(code, onUpdate) {
  if (!code) return null;

  const cached = newsStore[code];
  if (cached?.data && Date.now() - (cached.updatedAt || 0) < HISTORY_CACHE_MS) {
    return cached.data;
  }

  patchNewsStore({ [code]: { ...(cached || {}), loading: true, error: false } });
  onUpdate?.();

  try {
    const data = await fetchFundNewsApi(code);
    patchNewsStore({
      [code]: {
        loading: false,
        error: false,
        data,
        updatedAt: Date.now(),
      },
    });
    onUpdate?.();
    return data;
  } catch {
    patchNewsStore({
      [code]: {
        loading: false,
        error: true,
        data: cached?.data || { items: [], updatedAt: Date.now() },
        updatedAt: Date.now(),
      },
    });
    onUpdate?.();
    return newsStore[code]?.data;
  }
}

export function computeFundView(code) {
  const fund = getFundByCode(code);
  if (!fund) return null;

  const estimate = getEstimateInfo(code, fund);
  const position = getPosition(code);
  const latestNav = safeNumber(estimate.latestNav, safeNumber(fund.latestNav));
  const estimatedNav = safeNumber(estimate.estimatedNav, latestNav);
  const estimatedChangeRate = safeNumber(estimate.estimatedChangeRate);
  const estimatedChangeAmount = safeNumber(estimate.estimatedChangeAmount, estimatedNav - latestNav);
  const costAmount = position.shares * position.costNav;
  const marketValue = position.shares * estimatedNav;
  const todayProfit = position.shares * estimatedChangeAmount;
  const totalProfit = position.shares * (estimatedNav - position.costNav);
  const totalProfitRate = costAmount > 0 ? totalProfit / costAmount : 0;

  return {
    fund: {
      ...fund,
      latestNav,
    },
    estimate: {
      ...estimate,
      latestNav,
      estimatedNav,
      estimatedChangeRate,
      estimatedChangeAmount,
    },
    position,
    costAmount,
    marketValue,
    todayProfit,
    totalProfit,
    totalProfitRate,
    estimateTone: getEstimateTone(estimatedChangeRate),
    loadState: estimateStore[code] || { loading: false, error: false },
  };
}

export function buildTrendSeries(item) {
  const base = item.estimate.estimatedChangeRate * 0.8;
  const volatility = (item.fund.holdingsBias || 1) * 0.005;
  return Array.from({ length: 12 }, (_, index) => {
    const waveA = Math.sin((index + 1) * 0.85 + (item.fund.holdingsBias || 1)) * volatility;
    const waveB = Math.cos((index + 2) * 0.55) * volatility * 0.6;
    return base + waveA + waveB;
  });
}

export function getDrawerFundCode() {
  return drawerFundCode;
}

export function openDrawer(code) {
  setDrawerFundCode(code);
}

export function closeDrawer() {
  setDrawerFundCode("");
}
