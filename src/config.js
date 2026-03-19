export const STORAGE_KEY = "fund-estimator-v4";
export const NEWS_CLICK_STORAGE_KEY = "fund-estimator-news-clicks-v1";
export const NEWS_FAVORITE_STORAGE_KEY = "fund-estimator-news-favorites-v1";
export const NEWS_HISTORY_STORAGE_KEY = "fund-estimator-news-history-v1";
export const API_BASE = "/api/funds";
export const ESTIMATE_REFRESH_MS = 60000;
export const GOLD_REFRESH_MS = 5000;
export const ESTIMATE_CACHE_MS = 45000;
export const HISTORY_CACHE_MS = 30 * 60 * 1000;
export const FETCH_RETRY_COUNT = 2;

export const FALLBACK_FUND_CATALOG = [
  {
    code: "001875",
    name: "前海开源沪港深优势精选混合",
    type: "混合型",
    latestNav: 1.4821,
    dailyChangeRate: 0.0162,
    holdingsBias: 1.08,
  },
  {
    code: "161725",
    name: "招商中证白酒指数",
    type: "指数型",
    latestNav: 0.8763,
    dailyChangeRate: 0.0245,
    holdingsBias: 1.35,
  },
  {
    code: "163406",
    name: "兴全合润混合",
    type: "混合型",
    latestNav: 1.9652,
    dailyChangeRate: -0.0082,
    holdingsBias: 0.92,
  },
  {
    code: "005827",
    name: "易方达蓝筹精选混合",
    type: "混合型",
    latestNav: 2.1041,
    dailyChangeRate: 0.0111,
    holdingsBias: 1.02,
  },
  {
    code: "110022",
    name: "易方达消费行业股票",
    type: "股票型",
    latestNav: 3.286,
    dailyChangeRate: -0.0138,
    holdingsBias: 0.88,
  },
  {
    code: "012349",
    name: "广发价值核心混合",
    type: "混合型",
    latestNav: 1.1286,
    dailyChangeRate: 0.0098,
    holdingsBias: 0.97,
  },
];

export const DEFAULT_STATE = {
  watchlistCodes: ["001875", "161725", "163406"],
  positions: {
    "001875": { shares: 1280.56, costNav: 1.4312 },
    "161725": { shares: 980.15, costNav: 0.8451 },
  },
  selectedFundCode: "001875",
  sortBy: "default",
  holdingOnly: false,
};
